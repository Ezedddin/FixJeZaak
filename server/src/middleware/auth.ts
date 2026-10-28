import type { NextFunction, Request, Response } from 'express';
import { userIdForToken } from '../auth/sessions.js';
import { db } from '../db.js';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set by `requireAuth`: the signed-in user. */
      userId?: string;
    }
  }
}

export function bearerToken(req: Request): string | null {
  const header = req.header('authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match ? match[1].trim() : null;
}

/** Rejects requests without a valid session token. Everything that touches a
 * user's data, or spends AI credits, sits behind this. */
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const token = bearerToken(req);
    const userId = token ? await userIdForToken(token) : null;
    if (!userId) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }
    req.userId = userId;
    next();
  } catch (error) {
    next(error);
  }
}

/** `router.param` handler for `:id` / `:caseId`: the case must exist and
 * belong to the signed-in user. Someone else's case answers 404, exactly like
 * a case that doesn't exist, so ids can't be probed. Runs before any upload
 * middleware, so files for another user's case are never stored. */
export async function requireOwnCase(req: Request, res: Response, next: NextFunction, caseId: string) {
  try {
    const kase = await db.case.findUnique({ where: { id: caseId }, select: { userId: true } });
    if (!kase || kase.userId !== req.userId) {
      res.status(404).json({ error: 'case_not_found' });
      return;
    }
    next();
  } catch (error) {
    next(error);
  }
}
