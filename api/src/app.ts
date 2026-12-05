import cors from 'cors';
import { resolve } from 'node:path';
import express, { Router, type Express } from 'express';
import helmet from 'helmet';
import type { Container } from './container.js';
import { isDatabaseReady } from './db/connection.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { chatRoutes } from './modules/chat/chat.routes.js';
import { demoRoutes } from './modules/demo/demo.routes.js';
import { productRoutes } from './modules/products/product.routes.js';
import { uploadRoutes } from './modules/uploads/upload.routes.js';
import { errorHandler, notFound } from './shared/middlewares/error-handler.js';
import { httpLogger } from './shared/middlewares/http-logger.js';
import { createRateLimiters } from './shared/middlewares/rate-limit.js';
import { tenantContext } from './shared/middlewares/tenant-context.js';
import { requireTrustedOrigin } from './shared/middlewares/trusted-origin.js';

const JSON_BODY_LIMIT = '100kb';

export function createApp(container: Container): Express {
  const { env, controllers, authenticate } = container;
  const app = express();
  const limiters = createRateLimiters(env.RATE_LIMIT_ENABLED);

  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY);

  app.use(httpLogger);
  // Images are loaded by the web app, which may sit on another origin in development.
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: env.corsOrigins, exposedHeaders: ['X-Request-Id'] }));
  app.use(requireTrustedOrigin(env.corsOrigins));
  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.get('/health', (_req, res) => {
    const databaseUp = isDatabaseReady();
    res.status(databaseUp ? 200 : 503).json({
      status: databaseUp ? 'ok' : 'degraded',
      database: databaseUp ? 'up' : 'down',
      chat: container.chatConfigured ? 'configured' : 'missing_api_key',
    });
  });
  app.use(
    '/auth',
    authRoutes(controllers.auth, {
      authenticate,
      loginLimiters: limiters.login,
      registerLimiter: limiters.register,
    }),
  );
  if (controllers.demo) app.use('/demo', demoRoutes(controllers.demo));

  // Admin-only POST; GETs are public static files, like any catalog image. A missing file answers 404
  // here instead of falling into the private routes.
  app.use(
    '/uploads',
    uploadRoutes(controllers.uploads, { maxBytes: env.UPLOAD_MAX_BYTES, authenticate }),
    express.static(resolve(env.UPLOAD_DIR), { fallthrough: false, index: false, maxAge: '7d', immutable: true }),
  );

  // Default deny: every route below needs a valid session and runs inside the tenant context.
  const privateRoutes = Router();
  privateRoutes.use(authenticate, tenantContext);
  privateRoutes.use('/products', productRoutes(controllers.products));
  privateRoutes.use('/chat', chatRoutes(controllers.chat, limiters.chat));
  app.use(privateRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
