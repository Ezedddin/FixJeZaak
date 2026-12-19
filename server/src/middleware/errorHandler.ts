import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  // A rejected upload is the client's mistake, not a server error.
  if (err instanceof multer.MulterError) {
    res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'file_too_large' : 'invalid_upload' });
    return;
  }
  if (err instanceof Error && err.message === 'unsupported_file_type') {
    res.status(400).json({ error: 'unsupported_file_type' });
    return;
  }
  // eslint-disable-next-line no-console
  console.error('[error]', err);
  const message = err instanceof Error ? err.message : 'unknown_error';
  res.status(500).json({ error: 'internal_error', message });
}
