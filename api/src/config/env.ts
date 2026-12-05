import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

// npm scripts run inside api/, while the .env is shared at the repository root.
const ENV_FILE = resolve(process.cwd(), '..', '.env');

const EnvSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3333),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/mini-saas'),
});

export type Env = z.infer<typeof EnvSchema>;

export function loadEnv(): Env {
  if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);

  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Invalid environment variables:\n${issues.join('\n')}`);
  }
  return parsed.data;
}
