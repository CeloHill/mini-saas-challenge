import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError, InternalError, NotFoundError } from '../errors/app-error.js';

export const notFound: RequestHandler = (req) => {
  throw new NotFoundError(`Rota ${req.method} ${req.path} não encontrada.`);
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);

  const appError = error instanceof AppError ? error : new InternalError();
  if (appError.status >= 500) console.error(error);

  res.status(appError.status).json({
    error: { code: appError.code, message: appError.message },
  });
};
