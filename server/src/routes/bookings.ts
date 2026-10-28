import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { env } from '../env.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { notifyJuristOfBooking } from '../notify.js';
import { BOOKING_OPTIONS, PROFESSIONAL_IDS, PROFESSIONALS } from '../professionals.js';

export const bookingsRouter = Router();

bookingsRouter.get('/professionals', (_req, res) => {
  res.json(PROFESSIONALS);
});

const createBookingSchema = z.object({
  professionalId: z.enum(PROFESSIONAL_IDS as [string, ...string[]]),
  option: z.enum(BOOKING_OPTIONS),
  name: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(320),
  phone: z.string().trim().max(40).optional(),
  question: z.string().trim().min(1).max(4000),
});

bookingsRouter.post('/bookings', requireAuth, validateBody(createBookingSchema), async (req, res, next) => {
  try {
    const input = req.body as z.infer<typeof createBookingSchema>;
    const booking = await db.booking.create({ data: { ...input, userId: req.userId! } });
    const professional = PROFESSIONALS.find((p) => p.id === input.professionalId)!;
    void notifyJuristOfBooking({ ...input, professionalName: professional.name });
    res.status(201).json({ id: booking.id, status: booking.status });
  } catch (error) {
    next(error);
  }
});

/** Lets the juristen see incoming requests. Contains personal data, so it is
 * disabled unless ADMIN_TOKEN is configured, and requires that token. */
bookingsRouter.get('/bookings', async (req, res, next) => {
  try {
    if (!env.adminToken || req.header('x-admin-token') !== env.adminToken) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }
    const bookings = await db.booking.findMany({ orderBy: { createdAt: 'desc' } });
    res.json(bookings);
  } catch (error) {
    next(error);
  }
});
