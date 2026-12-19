import type { Mandate } from '@prisma/client';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { env } from '../env.js';
import { validateBody } from '../middleware/validate.js';
import {
  hashText,
  MANDATE_VERSION,
  normalizePostcode,
  renderMandateText,
  verificationCode,
} from '../mandate/template.js';

export const mandatesRouter = Router();

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T12:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) && date < new Date();
  }, 'invalid_date');

const detailsSchema = z.object({
  fullName: z.string().trim().min(2).max(200),
  dateOfBirth: isoDate.optional(),
  address: z.string().trim().min(3).max(200),
  postcode: z
    .string()
    .trim()
    .regex(/^\d{4}\s?[A-Za-z]{2}$/, 'invalid_postcode'),
  city: z.string().trim().min(2).max(100),
  authority: z.string().trim().min(2).max(200),
  subject: z.string().trim().min(3).max(300),
  reference: z.string().trim().max(100).optional(),
});

const signSchema = detailsSchema.extend({
  userId: z.string().min(1).max(100),
  signatureName: z.string().trim().min(2).max(200),
  consent: z.literal(true),
});

type Details = z.infer<typeof detailsSchema>;

function split(details: Details) {
  const { authority, subject, reference, ...principal } = details;
  return { principal, scope: { authority, subject, reference: reference || undefined } };
}

function sameName(a: string, b: string): boolean {
  const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLocaleLowerCase('nl-NL');
  return norm(a) === norm(b);
}

/** What the app gets back: no IP/user-agent, plus the verification code. */
export function publicMandate(mandate: Mandate) {
  return {
    id: mandate.id,
    caseId: mandate.caseId,
    version: mandate.version,
    fullName: mandate.fullName,
    authority: mandate.authority,
    subject: mandate.subject,
    reference: mandate.reference,
    text: mandate.text,
    verificationCode: verificationCode(mandate.textHash),
    signedAt: mandate.signedAt,
    revokedAt: mandate.revokedAt,
  };
}

export async function findActiveMandate(caseId: string) {
  return db.mandate.findFirst({ where: { caseId, revokedAt: null }, orderBy: { signedAt: 'desc' } });
}

async function caseExists(caseId: string): Promise<boolean> {
  return (await db.case.count({ where: { id: caseId } })) > 0;
}

/** Renders the text the user is about to sign, without storing anything. */
mandatesRouter.post('/cases/:caseId/mandates/preview', validateBody(detailsSchema), async (req, res, next) => {
  try {
    if (!(await caseExists(req.params.caseId))) {
      res.status(404).json({ error: 'case_not_found' });
      return;
    }
    const { principal, scope } = split(req.body as Details);
    res.json({ version: MANDATE_VERSION, text: renderMandateText(req.params.caseId, principal, scope, new Date()) });
  } catch (error) {
    next(error);
  }
});

/**
 * Signs a mandate. The server renders the text itself (never trusts text from
 * the client), requires explicit consent and the typed name to match, and
 * replaces any earlier active mandate for the same case.
 */
mandatesRouter.post('/cases/:caseId/mandates', validateBody(signSchema), async (req, res, next) => {
  try {
    const body = req.body as z.infer<typeof signSchema>;
    const existingCase = await db.case.findUnique({ where: { id: req.params.caseId } });
    if (!existingCase) {
      res.status(404).json({ error: 'case_not_found' });
      return;
    }
    if (existingCase.userId !== body.userId) {
      res.status(403).json({ error: 'not_case_owner' });
      return;
    }
    if (!sameName(body.signatureName, body.fullName)) {
      res.status(400).json({ error: 'signature_mismatch' });
      return;
    }

    const { principal, scope } = split(body);
    const signedAt = new Date();
    const text = renderMandateText(existingCase.id, principal, scope, signedAt, body.signatureName);

    const mandate = await db.$transaction(async (tx) => {
      await tx.mandate.updateMany({
        where: { caseId: existingCase.id, revokedAt: null },
        data: { revokedAt: signedAt },
      });
      return tx.mandate.create({
        data: {
          caseId: existingCase.id,
          userId: body.userId,
          version: MANDATE_VERSION,
          fullName: principal.fullName,
          dateOfBirth: principal.dateOfBirth,
          address: principal.address,
          postcode: normalizePostcode(principal.postcode),
          city: principal.city,
          authority: scope.authority,
          subject: scope.subject,
          reference: scope.reference,
          text,
          textHash: hashText(text),
          signatureName: body.signatureName,
          signedAt,
          signedIp: req.ip,
          signedAgent: req.header('user-agent')?.slice(0, 300),
        },
      });
    });

    res.status(201).json({ mandate: publicMandate(mandate) });
  } catch (error) {
    next(error);
  }
});

mandatesRouter.get('/cases/:caseId/mandates/active', async (req, res, next) => {
  try {
    const mandate = await findActiveMandate(req.params.caseId);
    if (!mandate) {
      res.status(404).json({ error: 'no_active_mandate' });
      return;
    }
    res.json({ mandate: publicMandate(mandate) });
  } catch (error) {
    next(error);
  }
});

/** Revoking also withdraws a filing request that was not handled yet. */
mandatesRouter.post('/cases/:caseId/mandates/:mandateId/revoke', async (req, res, next) => {
  try {
    const mandate = await db.mandate.findUnique({ where: { id: req.params.mandateId } });
    if (!mandate || mandate.caseId !== req.params.caseId) {
      res.status(404).json({ error: 'mandate_not_found' });
      return;
    }
    if (mandate.revokedAt) {
      res.json({ mandate: publicMandate(mandate) });
      return;
    }
    const revoked = await db.$transaction(async (tx) => {
      await tx.action.updateMany({
        where: { caseId: mandate.caseId, status: 'submission_requested' },
        data: { status: 'approved' },
      });
      return tx.mandate.update({ where: { id: mandate.id }, data: { revokedAt: new Date() } });
    });
    res.json({ mandate: publicMandate(revoked) });
  } catch (error) {
    next(error);
  }
});

/** For the juristen: all mandates incl. audit data. Requires ADMIN_TOKEN. */
mandatesRouter.get('/mandates', async (req, res, next) => {
  try {
    if (!env.adminToken || req.header('x-admin-token') !== env.adminToken) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }
    const mandates = await db.mandate.findMany({ orderBy: { signedAt: 'desc' } });
    res.json(mandates.map((m) => ({ ...m, verificationCode: verificationCode(m.textHash) })));
  } catch (error) {
    next(error);
  }
});

/** For the juristen: approved letters users asked FixJeZaak to file, each
 * with the active mandate to attach. Requires ADMIN_TOKEN. */
mandatesRouter.get('/submission-requests', async (req, res, next) => {
  try {
    if (!env.adminToken || req.header('x-admin-token') !== env.adminToken) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }
    const actions = await db.action.findMany({
      where: { status: 'submission_requested' },
      orderBy: { updatedAt: 'asc' },
    });
    const requests = await Promise.all(
      actions.map(async (action) => {
        const mandate = await findActiveMandate(action.caseId);
        return { action, mandate: mandate ? publicMandate(mandate) : null };
      }),
    );
    res.json(requests);
  } catch (error) {
    next(error);
  }
});
