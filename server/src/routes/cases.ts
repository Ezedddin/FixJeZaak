import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db.js';
import { requireOwnCase } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';

export const casesRouter = Router();

casesRouter.param('id', requireOwnCase);

// The owner always comes from the session, never from the request body.
const createCaseSchema = z.object({
  caseType: z.string().min(1).default('boete'),
});

casesRouter.post('/', validateBody(createCaseSchema), async (req, res, next) => {
  try {
    const { caseType } = req.body as z.infer<typeof createCaseSchema>;
    const kase = await db.case.create({ data: { userId: req.userId!, caseType } });
    res.status(201).json(kase);
  } catch (error) {
    next(error);
  }
});

casesRouter.get('/', async (req, res, next) => {
  try {
    const cases = await db.case.findMany({
      where: { userId: req.userId },
      orderBy: { updatedAt: 'desc' },
    });
    res.json(cases);
  } catch (error) {
    next(error);
  }
});

casesRouter.get('/:id', async (req, res, next) => {
  try {
    const kase = await db.case.findUnique({
      where: { id: req.params.id },
      include: {
        documents: true,
        actions: true,
        messages: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!kase) {
      res.status(404).json({ error: 'case_not_found' });
      return;
    }
    res.json(kase);
  } catch (error) {
    next(error);
  }
});
