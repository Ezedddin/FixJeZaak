import { timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../env.js';

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** True when the request carries the ADMIN_TOKEN (disabled when it is unset). */
export function isAdmin(req: Request): boolean {
  const token = req.header('x-admin-token') ?? '';
  return Boolean(env.adminToken) && safeEqual(token, env.adminToken);
}

/** Guards the juristen-only endpoints. */
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!isAdmin(req)) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  next();
}
