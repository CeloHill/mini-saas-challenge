import type { Request, Response } from 'express';
import { requireAuth } from '../../shared/auth/auth-context.js';
import { parseInput } from '../../shared/validation.js';
import { productInputSchema, productListQuerySchema, productPatchSchema } from './product.schemas.js';
import type { ProductService } from './product.service.js';

export class ProductController {
  constructor(private readonly service: ProductService) {}

  list = async (req: Request, res: Response): Promise<void> => {
    const query = parseInput(productListQuerySchema, req.query);
    res.json(await this.service.list(requireAuth(req), query));
  };

  stats = async (req: Request, res: Response): Promise<void> => {
    res.json(await this.service.stats(requireAuth(req).companyId));
  };

  get = async (req: Request<{ id: string }>, res: Response): Promise<void> => {
    res.json(await this.service.get(requireAuth(req).companyId, req.params.id));
  };

  create = async (req: Request, res: Response): Promise<void> => {
    const input = parseInput(productInputSchema, req.body);
    res.status(201).json(await this.service.create(requireAuth(req), input));
  };

  replace = async (req: Request<{ id: string }>, res: Response): Promise<void> => {
    const input = parseInput(productInputSchema, req.body);
    res.json(await this.service.update(requireAuth(req), req.params.id, input));
  };

  patch = async (req: Request<{ id: string }>, res: Response): Promise<void> => {
    const input = parseInput(productPatchSchema, req.body);
    res.json(await this.service.update(requireAuth(req), req.params.id, input));
  };

  remove = async (req: Request<{ id: string }>, res: Response): Promise<void> => {
    await this.service.remove(requireAuth(req), req.params.id);
    res.status(204).end();
  };
}
