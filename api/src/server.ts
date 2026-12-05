import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { buildContainer } from './container.js';
import { connectDatabase, disconnectDatabase } from './db/connection.js';
import { ensureIndexes } from './db/models.js';
import { PasswordHasher } from './modules/auth/password.js';
import { seedIfMissing } from './scripts/seed-database.js';
import { logger } from './shared/logger.js';

const SHUTDOWN_GRACE_MS = 5_000;
const SHUTDOWN_TIMEOUT_MS = 10_000;

async function main(): Promise<void> {
  const env = loadEnv();
  logger.level = env.LOG_LEVEL;

  if (env.jwtSecretGenerated) {
    logger.warn('JWT_SECRET is not set: using a random secret, so sessions end whenever the API restarts.');
  }
  if (env.DEMO_MODE) logger.info('demo mode on: GET /demo/accounts lists the demo accounts and their password');

  await connectDatabase(env.MONGODB_URI);
  await ensureIndexes();
  logger.info('database connected');

  // Docker Compose turns this on, so the evaluation environment starts with the demo data.
  if (env.SEED_ON_START && !(await seedIfMissing(new PasswordHasher(env.BCRYPT_COST)))) {
    logger.info('demo data already present: seed skipped');
  }

  const container = buildContainer(env);
  if (!container.chatConfigured) {
    logger.warn('ANTHROPIC_API_KEY is not set: the API starts normally, but POST /chat responds 503.');
  }

  const app = createApp(container);
  const server = app.listen(env.PORT, (error?: Error) => {
    if (error) {
      logger.fatal({ err: error, port: env.PORT }, 'could not open the port');
      process.exit(1);
    }
    logger.info({ port: env.PORT, model: env.ANTHROPIC_MODEL }, 'api listening');
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'shutting down');

    setTimeout(() => {
      logger.error('shutdown timed out; forcing exit');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS).unref();
    // Chat streams stay open until the reply ends, so they are cut after a grace period.
    setTimeout(() => server.closeAllConnections(), SHUTDOWN_GRACE_MS).unref();

    server.close(() => {
      // Replies cut by the shutdown are still being stored, so the database closes after them.
      void container.chatService
        .waitForReplies()
        .then(() => disconnectDatabase())
        .finally(() => process.exit(0));
    });
    server.closeIdleConnections();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((error: unknown) => {
  logger.fatal({ err: error }, 'failed to start api');
  process.exit(1);
});
