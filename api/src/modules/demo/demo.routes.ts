import { Router } from 'express';
import type { DemoController } from './demo.controller.js';

export function demoRoutes(controller: DemoController): Router {
  const router = Router();
  router.get('/accounts', controller.accounts);
  return router;
}
