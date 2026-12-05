import { Router } from 'express';
import { authorize } from '../auth/auth.middleware.js';
import type { ProductController } from './product.controller.js';

export function productRoutes(controller: ProductController): Router {
  const router = Router();
  const adminOnly = authorize('admin');

  router.get('/', controller.list);
  router.get('/stats', controller.stats);
  router.get('/:id', controller.get);
  router.post('/', adminOnly, controller.create);
  router.put('/:id', adminOnly, controller.replace);
  router.patch('/:id', adminOnly, controller.patch);
  router.delete('/:id', adminOnly, controller.remove);

  return router;
}
