import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    globalSetup: ['test/global-setup.ts'],
    setupFiles: ['test/setup.ts'],
    testTimeout: 30_000,
    hookTimeout: 120_000,
    env: {
      NODE_ENV: 'test',
      BCRYPT_COST: '4',
      RATE_LIMIT_ENABLED: 'false',
      JWT_SECRET: 'test-secret-with-at-least-thirty-two-chars!!',
      UPLOAD_DIR: 'tmp-test-uploads',
    },
  },
});
