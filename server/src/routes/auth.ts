import fs from 'node:fs/promises';
import { Router } from 'express';
import { z } from 'zod';
import { verifyGoogleIdToken } from '../auth/google.js';
import { createSession, hashToken } from '../auth/sessions.js';
import { db } from '../db.js';
import { env } from '../env.js';
import { bearerToken, requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

export const authRouter = Router();

function publicUser(user: { id: string; email: string; name: string; picture: string | null; createdAt: Date }) {
  return { id: user.id, email: user.email, name: user.name, picture: user.picture, createdAt: user.createdAt };
}

const googleSchema = z.object({ idToken: z.string().min(1).max(4096) });

/** Exchanges a Google ID token (from the app's native Google sign-in) for a
 * FixJeZaak session. The first sign-in creates the account. */
authRouter.post('/google', validateBody(googleSchema), async (req, res, next) => {
  try {
    if (env.googleClientIds.length === 0) {
      res.status(503).json({ error: 'google_not_configured' });
      return;
    }
    const { idToken } = req.body as z.infer<typeof googleSchema>;
    const identity = await verifyGoogleIdToken(idToken);
    if (!identity) {
      res.status(401).json({ error: 'invalid_google_token' });
      return;
    }

    const profile = { email: identity.email, name: identity.name, picture: identity.picture ?? null };
    const user = await db.user.upsert({
      where: { googleSub: identity.sub },
      create: { googleSub: identity.sub, ...profile },
      update: profile,
    });
    const token = await createSession(user.id);
    res.json({ token, user: publicUser(user) });
  } catch (error) {
    next(error);
  }
});

authRouter.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await db.user.findUnique({ where: { id: req.userId } });
    if (!user) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }
    res.json({ user: publicUser(user) });
  } catch (error) {
    next(error);
  }
});

/** Ends only this device's session. */
authRouter.post('/logout', requireAuth, async (req, res, next) => {
  try {
    await db.session.deleteMany({ where: { tokenHash: hashToken(bearerToken(req)!) } });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});

/** Deletes the account and everything stored for it: cases (with their
 * messages, documents and actions), uploaded files, booking requests and all
 * sessions. */
authRouter.delete('/me', requireAuth, async (req, res, next) => {
  try {
    const userId = req.userId!;
    const documents = await db.document.findMany({
      where: { case: { userId } },
      select: { storagePath: true },
    });
    await db.$transaction([
      db.case.deleteMany({ where: { userId } }),
      db.booking.deleteMany({ where: { userId } }),
      db.user.delete({ where: { id: userId } }),
    ]);
    await Promise.all(documents.map((d) => fs.unlink(d.storagePath).catch(() => undefined)));
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});
