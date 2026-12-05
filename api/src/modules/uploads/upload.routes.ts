import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import { BadRequestError, PayloadTooLargeError, ValidationError } from '../../shared/errors/app-error.js';
import { tenantContext } from '../../shared/middlewares/tenant-context.js';
import { authorize } from '../auth/auth.middleware.js';
import type { UploadController } from './upload.controller.js';

const BYTES_PER_MEGABYTE = 1024 * 1024;

function formatMegabytes(bytes: number): string {
  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(bytes / BYTES_PER_MEGABYTE)} MB`;
}

// Multer errors are translated here, where the configured limit is known.
function receiveSingleFile(maxBytes: number): RequestHandler {
  const single = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1, fields: 0 },
  }).single('file');

  return (req, res, next) => {
    single(req, res, (error: unknown) => {
      if (!error) return next();
      if (!(error instanceof multer.MulterError)) {
        // Parser errors (a cut-off or malformed body) are plain Errors, but the client caused them.
        return next(new BadRequestError('BAD_REQUEST', 'Envio de arquivo inválido.'));
      }
      if (error.code === 'LIMIT_FILE_SIZE') {
        return next(new PayloadTooLargeError(`A imagem pode ter no máximo ${formatMegabytes(maxBytes)}.`));
      }
      next(new ValidationError('Envio de arquivo inválido.', [{ field: error.field ?? 'file', message: error.code }]));
    });
  };
}

// Only POST lives here; the app serves image GETs as static files right after this router,
// so authentication sits on the route itself.
export function uploadRoutes(
  controller: UploadController,
  options: { maxBytes: number; authenticate: RequestHandler; limiter: RequestHandler },
): Router {
  const router = Router();
  router.post(
    '/images',
    options.authenticate,
    authorize('admin'),
    options.limiter,
    receiveSingleFile(options.maxBytes),
    // Multer resumes from stream events, outside the request's AsyncLocalStorage, so the tenant scope opens after it.
    tenantContext,
    controller.uploadImage,
  );
  return router;
}
