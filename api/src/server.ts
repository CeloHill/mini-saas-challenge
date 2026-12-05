import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { buildContainer } from './container.js';
import { connectDatabase, disconnectDatabase } from './db/connection.js';
import { ensureIndexes } from './db/models.js';

async function main(): Promise<void> {
  const env = loadEnv();
  if (env.jwtSecretGenerated) {
    console.warn('JWT_SECRET is not set: using a random secret, so sessions end whenever the API restarts.');
  }

  if (env.DEMO_MODE) console.log('Demo mode on: GET /demo/accounts lists the demo accounts and their password');

  await connectDatabase(env.MONGODB_URI);
  await ensureIndexes();
  console.log('Database connected');

  const app = createApp(buildContainer(env));
  const server = app.listen(env.PORT, (error?: Error) => {
    if (error) {
      console.error(`Could not open port ${env.PORT}`, error);
      process.exit(1);
    }
    console.log(`API listening on http://localhost:${env.PORT}`);
  });

  const shutdown = () => {
    server.close(() => {
      void disconnectDatabase().finally(() => process.exit(0));
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((error: unknown) => {
  console.error('Failed to start the API', error);
  process.exit(1);
});
