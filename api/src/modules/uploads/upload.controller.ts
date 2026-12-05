import type { Request, Response } from 'express';
import { requireAuth } from '../../shared/auth/auth-context.js';
import { ValidationError } from '../../shared/errors/app-error.js';
import { detectImageType, type StorageProvider } from './storage.js';

export class UploadController {
  constructor(private readonly storage: StorageProvider) {}

  uploadImage = async (req: Request, res: Response): Promise<void> => {
    const auth = requireAuth(req);
    const file = req.file;
    if (!file) {
      throw new ValidationError('Dados inválidos.', [{ field: 'file', message: 'Envie a imagem no campo "file".' }]);
    }
    const extension = detectImageType(file.buffer);
    if (!extension) {
      throw new ValidationError('Dados inválidos.', [
        { field: 'file', message: 'Formato não suportado. Use PNG, JPEG ou WebP.' },
      ]);
    }
    const { url } = await this.storage.saveImage(auth.companyId, file.buffer, extension);
    res.status(201).json({ url });
  };
}
