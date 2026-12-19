import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Action, AuthorityResponse, Mandate } from '@prisma/client';
import multer from 'multer';
import { Router } from 'express';
import { z } from 'zod';
import { adminPage } from '../admin/page.js';
import { db } from '../db.js';
import { requireAdmin } from '../middleware/adminAuth.js';
import { validateBody } from '../middleware/validate.js';
import { PROFESSIONAL_IDS, PROFESSIONALS } from '../professionals.js';
import { publicResponse, RESPONSE_KINDS, RESPONSE_OUTCOMES } from '../responses/view.js';
import { UPLOAD_DIR } from '../storage/fileStorage.js';
import { toJson } from '../utils/json.js';
import { findActiveMandate, publicMandate } from './mandates.js';

/**
 * The juristen website (GET /admin) and the API behind it. The page itself
 * holds no data; every /admin/api call needs the ADMIN_TOKEN.
 */
export const adminRouter = Router();

adminRouter.get('/', (_req, res) => {
  const nonce = randomBytes(16).toString('base64');
  res
    .set({
      'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
      'x-frame-options': 'DENY',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'cache-control': 'no-store',
    })
    .type('html')
    .send(adminPage(nonce));
});

adminRouter.use('/api', requireAdmin);

adminRouter.get('/api/me', (_req, res) => {
  res.json({ ok: true, juristen: PROFESSIONALS.map((p) => ({ id: p.id, name: p.name })) });
});

interface LetterPayload {
  recipient?: string;
  paragraphs?: string[];
  mandateId?: string;
  submissionRequestedAt?: string;
  submittedAt?: string;
  submittedBy?: { id: string; name: string };
  juristNote?: string;
  usedKnowledge?: { title: string; law?: string; article?: string; verified?: boolean }[];
  citedArticles?: string[];
  citationWarnings?: string[];
  deadline?: string;
}

function submissionView(action: Action, mandate: Mandate | null, responses: AuthorityResponse[] = []) {
  const payload = (action.payload as LetterPayload | null) ?? {};
  return {
    actionId: action.id,
    caseId: action.caseId,
    status: action.status,
    recipient: payload.recipient ?? mandate?.authority ?? null,
    paragraphs: payload.paragraphs ?? [],
    requestedAt: payload.submissionRequestedAt ?? action.updatedAt.toISOString(),
    submittedAt: payload.submittedAt ?? null,
    submittedBy: payload.submittedBy ?? null,
    juristNote: payload.juristNote ?? null,
    citedArticles: payload.citedArticles ?? [],
    // Articles in the letter that were not in the knowledge base.
    citationWarnings: payload.citationWarnings ?? [],
    deadline: payload.deadline ?? 'onbekend',
    unverifiedSources: (payload.usedKnowledge ?? []).filter((k) => !k.verified).map((k) => k.title),
    responses: responses.map(publicResponse),
    mandate: mandate
      ? { ...publicMandate(mandate), address: mandate.address, postcode: mandate.postcode, city: mandate.city }
      : null,
  };
}

/** Open requests (oldest first) or the 50 most recently handled ones. */
adminRouter.get('/api/submissions', async (req, res, next) => {
  try {
    const done = req.query.state === 'done';
    const actions = await db.action.findMany({
      where: { status: done ? 'submitted' : 'submission_requested' },
      orderBy: { updatedAt: done ? 'desc' : 'asc' },
      take: done ? 50 : undefined,
    });
    const views = await Promise.all(
      actions.map(async (action) => {
        const mandateId = ((action.payload as LetterPayload | null) ?? {}).mandateId;
        const mandate = done && mandateId
          ? await db.mandate.findUnique({ where: { id: mandateId } })
          : await findActiveMandate(action.caseId);
        const responses = done
          ? await db.authorityResponse.findMany({ where: { actionId: action.id }, orderBy: { receivedAt: 'asc' } })
          : [];
        return submissionView(action, mandate, responses);
      }),
    );
    res.json(views);
  } catch (error) {
    next(error);
  }
});

const markSubmittedSchema = z.object({
  juristId: z.enum(PROFESSIONAL_IDS as [string, ...string[]]),
  note: z.string().trim().max(1000).optional(),
});

/** A jurist filed the objection: the app picks this up and tells the user. */
adminRouter.post('/api/submissions/:actionId/submitted', validateBody(markSubmittedSchema), async (req, res, next) => {
  try {
    const { juristId, note } = req.body as z.infer<typeof markSubmittedSchema>;
    const action = await db.action.findUnique({ where: { id: req.params.actionId } });
    if (!action) {
      res.status(404).json({ error: 'action_not_found' });
      return;
    }
    if (action.status !== 'submission_requested') {
      res.status(409).json({ error: 'not_open', status: action.status });
      return;
    }
    const mandate = await findActiveMandate(action.caseId);
    if (!mandate) {
      // The user revoked it in the meantime: FixJeZaak may no longer act.
      res.status(409).json({ error: 'mandate_revoked' });
      return;
    }

    const jurist = PROFESSIONALS.find((p) => p.id === juristId)!;
    const payload = (action.payload as Record<string, unknown> | null) ?? {};
    const updated = await db.action.update({
      where: { id: action.id },
      data: {
        status: 'submitted',
        payload: toJson({
          ...payload,
          submittedAt: new Date().toISOString(),
          submittedBy: { id: jurist.id, name: jurist.name },
          ...(note ? { juristNote: note } : {}),
        }),
      },
    });
    await db.case.update({ where: { id: action.caseId }, data: { status: 'submitted' } });
    res.json(submissionView(updated, mandate));
  } catch (error) {
    next(error);
  }
});

adminRouter.get('/api/bookings', async (_req, res, next) => {
  try {
    const bookings = await db.booking.findMany({ orderBy: { createdAt: 'desc' }, take: 200 });
    res.json(bookings);
  } catch (error) {
    next(error);
  }
});

const bookingStatusSchema = z.object({ status: z.enum(['requested', 'contacted', 'done']) });

adminRouter.post('/api/bookings/:id/status', validateBody(bookingStatusSchema), async (req, res, next) => {
  try {
    const existing = await db.booking.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      res.status(404).json({ error: 'booking_not_found' });
      return;
    }
    const booking = await db.booking.update({
      where: { id: existing.id },
      data: { status: (req.body as z.infer<typeof bookingStatusSchema>).status },
    });
    res.json(booking);
  } catch (error) {
    next(error);
  }
});

const RESPONSE_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

const responseUpload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '');
      cb(null, `response-${Date.now()}-${randomBytes(6).toString('hex')}${ext}`);
    },
  }),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!RESPONSE_MIME_TYPES.includes(file.mimetype)) {
      cb(new Error('unsupported_file_type'));
      return;
    }
    cb(null, true);
  },
});

const optionalText = z
  .string()
  .trim()
  .transform((v) => v || undefined)
  .optional();

const responseSchema = z
  .object({
    juristId: z.enum(PROFESSIONAL_IDS as [string, ...string[]]),
    kind: z.enum(RESPONSE_KINDS),
    outcome: z.preprocess((v) => (v === '' ? undefined : v), z.enum(RESPONSE_OUTCOMES).optional()),
    summary: z.string().trim().min(5).max(3000),
    // One step per line in the form.
    nextSteps: optionalText.transform((v) =>
      (v ?? '')
        .split('\n')
        .map((line) => line.replace(/^[-•*]\s*/, '').trim())
        .filter(Boolean)
        .slice(0, 10),
    ),
    amountSaved: z.preprocess(
      (v) => (v === '' || v === undefined ? undefined : Number(String(v).replace(',', '.'))),
      z.number().min(0).max(1_000_000).optional(),
    ),
    receivedAt: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine((v) => !Number.isNaN(Date.parse(`${v}T12:00:00Z`)) && Date.parse(`${v}T12:00:00Z`) <= Date.now() + 86_400_000, 'invalid_date'),
  })
  .refine((v) => (v.kind === 'beslissing') === Boolean(v.outcome), {
    message: 'outcome_required_for_decision_only',
    path: ['outcome'],
  });

/**
 * A jurist records a letter from the authority about a filed objection,
 * optionally with the scanned letter. The app shows it to the user.
 */
adminRouter.post('/api/submissions/:actionId/responses', responseUpload.single('file'), async (req, res, next) => {
  const removeUpload = () => (req.file ? fs.unlink(req.file.path).catch(() => undefined) : Promise.resolve());
  try {
    const parsed = responseSchema.safeParse(req.body);
    if (!parsed.success) {
      await removeUpload();
      res.status(400).json({ error: 'invalid_request', details: parsed.error.flatten() });
      return;
    }
    const action = await db.action.findUnique({ where: { id: req.params.actionId } });
    if (!action) {
      await removeUpload();
      res.status(404).json({ error: 'action_not_found' });
      return;
    }
    if (action.status !== 'submitted') {
      await removeUpload();
      res.status(409).json({ error: 'not_submitted', status: action.status });
      return;
    }

    const input = parsed.data;
    const jurist = PROFESSIONALS.find((p) => p.id === input.juristId)!;
    const response = await db.authorityResponse.create({
      data: {
        caseId: action.caseId,
        actionId: action.id,
        kind: input.kind,
        outcome: input.outcome,
        summary: input.summary,
        nextSteps: toJson(input.nextSteps),
        amountSaved: input.outcome && input.outcome !== 'ongegrond' ? input.amountSaved : undefined,
        receivedAt: new Date(`${input.receivedAt}T12:00:00Z`),
        juristId: jurist.id,
        juristName: jurist.name,
        ...(req.file
          ? { fileName: req.file.originalname.slice(0, 200), fileMime: req.file.mimetype, storagePath: req.file.path }
          : {}),
      },
    });
    if (input.kind === 'beslissing') {
      await db.case.update({ where: { id: action.caseId }, data: { status: 'closed' } });
    }
    res.status(201).json(publicResponse(response));
  } catch (error) {
    await removeUpload();
    next(error);
  }
});
