import type { ErrorRequestHandler, RequestHandler } from 'express';
import mongoose from 'mongoose';
import {
  AppError,
  BadRequestError,
  ConflictError,
  InternalError,
  NotFoundError,
  PayloadTooLargeError,
  ValidationError,
} from '../errors/app-error.js';
import { isDuplicateKeyError } from '../errors/mongo-errors.js';
import { logger } from '../logger.js';

export const notFound: RequestHandler = (req) => {
  throw new NotFoundError(`Rota ${req.method} ${req.path} não encontrada.`);
};

interface HttpClientError {
  status: number;
  type?: string;
}

function isHttpClientError(error: unknown): error is HttpClientError {
  if (typeof error !== 'object' || error === null) return false;
  const status = (error as { status?: unknown }).status;
  return typeof status === 'number' && status >= 400 && status < 500;
}

function fromHttpClientError(error: HttpClientError): AppError {
  if (error.type === 'entity.parse.failed') {
    return new BadRequestError('INVALID_JSON', 'Corpo da requisição não é um JSON válido.');
  }
  if (error.status === 404) return new NotFoundError();
  if (error.status === 413) return new PayloadTooLargeError();
  return new BadRequestError('BAD_REQUEST', 'Requisição inválida.', error.status);
}

export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;
  if (error instanceof mongoose.Error.CastError) return new NotFoundError();
  if (error instanceof mongoose.Error.ValidationError) {
    return new ValidationError(
      undefined,
      Object.values(error.errors).map((e) => ({ field: e.path, message: e.message })),
    );
  }
  if (isDuplicateKeyError(error)) return new ConflictError('DUPLICATE', 'Já existe um registro com esses dados.');
  if (isHttpClientError(error)) return fromHttpClientError(error);
  return new InternalError();
}

export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  const appError = toAppError(error);
  const log = req.log ?? logger;
  if (appError.status >= 500) log.error({ err: error, code: appError.code }, 'request failed');

  // On a stream (SSE) the headers are already out, so all that is left is to end it.
  if (res.headersSent) {
    res.end();
    return;
  }

  res.status(appError.status).json({
    error: {
      code: appError.code,
      message: appError.message,
      ...(appError.details !== undefined && appError.status < 500 ? { details: appError.details } : {}),
    },
    requestId: req.id,
  });
};
