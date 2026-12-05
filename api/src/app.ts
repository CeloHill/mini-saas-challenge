import cors from 'cors';
import express, { Router } from 'express';
import helmet from 'helmet';
import type { Container } from './container.js';
import { isDatabaseReady } from './db/connection.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { demoRoutes } from './modules/demo/demo.routes.js';
import { productRoutes } from './modules/products/product.routes.js';
import { errorHandler, notFound } from './shared/middlewares/error-handler.js';
import { tenantContext } from './shared/middlewares/tenant-context.js';
import { requireTrustedOrigin } from './shared/middlewares/trusted-origin.js';

const JSON_BODY_LIMIT = '100kb';

export function createApp(container: Container) {
  const { env, controllers, authenticate } = container;
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: env.corsOrigins }));
  app.use(requireTrustedOrigin(env.corsOrigins));
  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.get('/health', (_req, res) => {
    const databaseUp = isDatabaseReady();
    res.status(databaseUp ? 200 : 503).json({
      status: databaseUp ? 'ok' : 'degraded',
      database: databaseUp ? 'up' : 'down',
    });
  });
  app.use('/auth', authRoutes(controllers.auth, { authenticate }));
  if (controllers.demo) app.use('/demo', demoRoutes(controllers.demo));

  // Default deny: every route below needs a valid session and runs inside the tenant context.
  const privateRoutes = Router();
  privateRoutes.use(authenticate, tenantContext);
  privateRoutes.use('/products', productRoutes(controllers.products));
  app.use(privateRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
