import fs from 'node:fs';
import { Router } from 'express';
import { db } from '../db.js';
import { publicResponse } from '../responses/view.js';

/** Read-only: the app fetches the authority's responses for a case. */
export const responsesRouter = Router();

responsesRouter.get('/cases/:caseId/responses', async (req, res, next) => {
  try {
    const responses = await db.authorityResponse.findMany({
      where: { caseId: req.params.caseId },
      orderBy: { receivedAt: 'asc' },
    });
    res.json(responses.map(publicResponse));
  } catch (error) {
    next(error);
  }
});

responsesRouter.get('/cases/:caseId/responses/:responseId/file', async (req, res, next) => {
  try {
    const response = await db.authorityResponse.findUnique({ where: { id: req.params.responseId } });
    if (!response || response.caseId !== req.params.caseId || !response.storagePath || !fs.existsSync(response.storagePath)) {
      res.status(404).json({ error: 'file_not_found' });
      return;
    }
    const safeName = (response.fileName ?? 'brief').replace(/[^\w.\- ]+/g, '_');
    res.set({
      'content-type': response.fileMime ?? 'application/octet-stream',
      'content-disposition': `inline; filename="${safeName}"`,
      'x-content-type-options': 'nosniff',
      'cache-control': 'private, no-store',
    });
    fs.createReadStream(response.storagePath).pipe(res);
  } catch (error) {
    next(error);
  }
});
