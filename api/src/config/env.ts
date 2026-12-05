import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

// The .env is shared at the repository root, three levels above this file in both src/ and dist/.
const ENV_FILE = fileURLToPath(new URL('../../../.env', import.meta.url));

const MIN_JWT_SECRET_LENGTH = 32;
const GENERATED_JWT_SECRET_BYTES = 48;
const DEFAULT_SESSION_TTL_SECONDS = 8 * 60 * 60;
const DEFAULT_BCRYPT_COST = 12;
const DEFAULT_UPLOAD_MAX_BYTES = 2 * 1024 * 1024;

const booleanish = z.enum(['true', 'false', '1', '0']).transform((value) => value === 'true' || value === '1');

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3333),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/mini-saas'),
  JWT_SECRET: z.string().trim().optional(),
  JWT_EXPIRES_IN_SECONDS: z.coerce.number().int().positive().default(DEFAULT_SESSION_TTL_SECONDS),
  BCRYPT_COST: z.coerce.number().int().min(4).max(15).default(DEFAULT_BCRYPT_COST),
  SESSION_COOKIE_SECURE: booleanish.optional(),
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost:8080'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  RATE_LIMIT_ENABLED: booleanish.default(true),
  UPLOAD_DIR: z.string().default('uploads'),
  UPLOAD_MAX_BYTES: z.coerce.number().int().positive().default(DEFAULT_UPLOAD_MAX_BYTES),
  DEMO_MODE: booleanish.optional(),
  SEED_ON_START: booleanish.default(false),
  ANTHROPIC_API_KEY: z.string().trim().optional(),
  ANTHROPIC_MODEL: z.string().min(1).default('claude-opus-5-5'),
  ANTHROPIC_EFFORT: z.enum(['low', 'medium', 'high', 'xhigh', 'max']).default('low'),
  ANTHROPIC_MAX_TOKENS: z.coerce.number().int().min(1024).default(16000),
  ANTHROPIC_REFUSAL_FALLBACK: booleanish.default(true),
  CHAT_MAX_ITERATIONS: z.coerce.number().int().min(1).max(10).default(5),
  CHAT_HISTORY_MESSAGES: z.coerce.number().int().min(0).max(100).default(20),
});

type ParsedEnv = z.infer<typeof EnvSchema>;

export type Env = Omit<
  ParsedEnv,
  'JWT_SECRET' | 'SESSION_COOKIE_SECURE' | 'CORS_ORIGINS' | 'DEMO_MODE' | 'ANTHROPIC_API_KEY'
> & {
  JWT_SECRET: string;
  jwtSecretGenerated: boolean;
  SESSION_COOKIE_SECURE: boolean;
  DEMO_MODE: boolean;
  ANTHROPIC_API_KEY: string | undefined;
  corsOrigins: string[];
};

// Pure, so tests can check each rule without touching process.env or the .env file.
export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Invalid environment variables:\n${issues.join('\n')}`);
  }

  const { JWT_SECRET, SESSION_COOKIE_SECURE, CORS_ORIGINS, DEMO_MODE, ANTHROPIC_API_KEY, ...rest } = parsed.data;
  const production = rest.NODE_ENV === 'production';

  if (JWT_SECRET && JWT_SECRET.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(`JWT_SECRET must be at least ${MIN_JWT_SECRET_LENGTH} characters long.`);
  }
  if (!JWT_SECRET && production) throw new Error('JWT_SECRET is required in production.');

  // Demo mode publishes the demo accounts and their password.
  const demoMode = DEMO_MODE ?? !production;
  if (demoMode && production) throw new Error('DEMO_MODE cannot be on in production.');
  // The seed creates accounts with a public password.
  if (rest.SEED_ON_START && production) throw new Error('SEED_ON_START cannot be on in production.');

  return {
    ...rest,
    // No fixed fallback: anyone could sign tokens with a secret published in the repo.
    JWT_SECRET: JWT_SECRET || randomBytes(GENERATED_JWT_SECRET_BYTES).toString('base64url'),
    jwtSecretGenerated: !JWT_SECRET,
    SESSION_COOKIE_SECURE: SESSION_COOKIE_SECURE ?? production,
    DEMO_MODE: demoMode,
    ANTHROPIC_API_KEY: ANTHROPIC_API_KEY || undefined,
    corsOrigins: CORS_ORIGINS.split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  };
}

// Tests never read the developer's .env: they set their own variables in vitest.config.ts.
export function loadEnv(): Env {
  if (process.env.NODE_ENV !== 'test' && existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);
  return parseEnv(process.env);
}
