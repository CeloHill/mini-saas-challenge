import type { Request, RequestHandler } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { TooManyRequestsError } from '../errors/app-error.js';
import { EMAIL_MAX_LENGTH } from '../validation.js';

const MINUTE_MS = 60 * 1000;

const LOGIN_WINDOW_MS = 15 * MINUTE_MS;
const LOGIN_FAILURES_PER_ACCOUNT = 10;
const LOGIN_FAILURES_PER_IP = 50;

const REGISTER_WINDOW_MS = 60 * MINUTE_MS;
const REGISTRATIONS_PER_IP = 20;

const CHAT_WINDOW_MS = MINUTE_MS;
const CHAT_MESSAGES_PER_USER = 20;

const UPLOAD_WINDOW_MS = 60 * MINUTE_MS;
const UPLOADS_PER_USER = 60;

export interface RateLimiters {
  login: RequestHandler[];
  register: RequestHandler;
  chat: RequestHandler;
  upload: RequestHandler;
}

const passthrough: RequestHandler = (_req, _res, next) => next();

const clientIp = (req: Request) => ipKeyGenerator(req.ip ?? '');

// The body is not validated yet, so the e-mail is normalized and capped before it becomes a key.
function loginEmail(req: Request): string {
  const email: unknown = req.body?.email;
  return typeof email === 'string' ? email.trim().toLowerCase().slice(0, EMAIL_MAX_LENGTH) : '';
}

// In memory, enough for a single instance. Login limits count only failures and are keyed by IP,
// so a correct sign-in is never blocked and nobody can lock a victim out by failing on purpose.
export function createRateLimiters(enabled: boolean): RateLimiters {
  if (!enabled) return { login: [passthrough], register: passthrough, chat: passthrough, upload: passthrough };

  const common = {
    standardHeaders: 'draft-8' as const,
    legacyHeaders: false,
    handler: ((_req, _res, next) => next(new TooManyRequestsError())) as RequestHandler,
  };
  const loginCommon = { ...common, windowMs: LOGIN_WINDOW_MS, skipSuccessfulRequests: true };

  return {
    login: [
      rateLimit({ ...loginCommon, limit: LOGIN_FAILURES_PER_IP, keyGenerator: clientIp }),
      rateLimit({
        ...loginCommon,
        limit: LOGIN_FAILURES_PER_ACCOUNT,
        keyGenerator: (req) => `${clientIp(req)}:${loginEmail(req)}`,
      }),
    ],
    register: rateLimit({ ...common, windowMs: REGISTER_WINDOW_MS, limit: REGISTRATIONS_PER_IP }),
    // The chat spends LLM tokens, so it is limited per user.
    chat: rateLimit({
      ...common,
      windowMs: CHAT_WINDOW_MS,
      limit: CHAT_MESSAGES_PER_USER,
      keyGenerator: (req) => req.auth?.userId ?? clientIp(req),
    }),
    // Each upload writes to disk, so it is limited per user as well.
    upload: rateLimit({
      ...common,
      windowMs: UPLOAD_WINDOW_MS,
      limit: UPLOADS_PER_USER,
      keyGenerator: (req) => req.auth?.userId ?? clientIp(req),
    }),
  };
}
