import express from 'express';
import { isDatabaseReady } from './db/connection.js';
import { errorHandler, notFound } from './shared/middlewares/error-handler.js';

export function createApp() {
  const app = express();

  app.get('/health', (_req, res) => {
    const databaseUp = isDatabaseReady();
    res.status(databaseUp ? 200 : 503).json({
      status: databaseUp ? 'ok' : 'degraded',
      database: databaseUp ? 'up' : 'down',
    });
  });

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
