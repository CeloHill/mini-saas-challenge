import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

// npm scripts run inside api/, while the .env is shared at the repository root.
const ENV_FILE = resolve(process.cwd(), '..', '.env');

const MIN_JWT_SECRET_LENGTH = 32;
const GENERATED_JWT_SECRET_BYTES = 48;
const DEFAULT_SESSION_TTL_SECONDS = 8 * 60 * 60;
const DEFAULT_BCRYPT_COST = 12;

const booleanish = z.enum(['true', 'false']).transform((value) => value === 'true');

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3333),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/mini-saas'),
  JWT_SECRET: z.string().trim().optional(),
  JWT_EXPIRES_IN_SECONDS: z.coerce.number().int().positive().default(DEFAULT_SESSION_TTL_SECONDS),
  BCRYPT_COST: z.coerce.number().int().min(4).max(15).default(DEFAULT_BCRYPT_COST),
  SESSION_COOKIE_SECURE: booleanish.optional(),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  DEMO_MODE: booleanish.optional(),
});

type ParsedEnv = z.infer<typeof EnvSchema>;

export type Env = Omit<ParsedEnv, 'JWT_SECRET' | 'SESSION_COOKIE_SECURE' | 'CORS_ORIGINS' | 'DEMO_MODE'> & {
  JWT_SECRET: string;
  jwtSecretGenerated: boolean;
  SESSION_COOKIE_SECURE: boolean;
  DEMO_MODE: boolean;
  corsOrigins: string[];
};

export function loadEnv(): Env {
  if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);

  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Invalid environment variables:\n${issues.join('\n')}`);
  }

  const { JWT_SECRET, SESSION_COOKIE_SECURE, CORS_ORIGINS, DEMO_MODE, ...rest } = parsed.data;
  const production = rest.NODE_ENV === 'production';

  if (JWT_SECRET && JWT_SECRET.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters long.`);
  }
  if (!JWT_SECRET && production) throw new Error('JWT_SECRET is required in production.');

  // Demo mode publishes the demo accounts and their password.
  const demoMode = DEMO_MODE ?? !production;
  if (demoMode && production) throw new Error('DEMO_MODE cannot be on in production.');

  return {
    ...rest,
    // No fixed fallback: anyone could sign tokens with a secret published in the repo.
    JWT_SECRET: JWT_SECRET || randomBytes(GENERATED_JWT_SECRET_BYTES).toString('base64url'),
    jwtSecretGenerated: !JWT_SECRET,
    SESSION_COOKIE_SECURE: SESSION_COOKIE_SECURE ?? production,
    DEMO_MODE: demoMode,
    corsOrigins: CORS_ORIGINS.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  };
}
