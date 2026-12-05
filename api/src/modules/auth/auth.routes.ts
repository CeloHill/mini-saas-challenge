import { Router, type RequestHandler } from 'express';
import type { AuthController } from './auth.controller.js';

const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

export function authRoutes(controller: AuthController, guards: { authenticate: RequestHandler }): Router {
  const router = Router();
  router.use(noStore);
  router.post('/register', controller.register);
  router.post('/login', controller.login);
  router.get('/me', guards.authenticate, controller.me);
  // No authenticate: logging out with an expired or revoked cookie must still clear it.
  router.post('/logout', controller.logout);
  return router;
}
