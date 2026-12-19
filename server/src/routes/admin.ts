import { randomBytes } from 'node:crypto';
import type { Action, Mandate } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { adminPage } from '../admin/page.js';
import { db } from '../db.js';
import { requireAdmin } from '../middleware/adminAuth.js';
import { validateBody } from '../middleware/validate.js';
import { PROFESSIONAL_IDS, PROFESSIONALS } from '../professionals.js';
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
}

function submissionView(action: Action, mandate: Mandate | null) {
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
        return submissionView(action, mandate);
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
