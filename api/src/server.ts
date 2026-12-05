import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './db/connection.js';

async function main(): Promise<void> {
  const env = loadEnv();

  await connectDatabase(env.MONGODB_URI);
  console.log('Database connected');

  const app = createApp();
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
