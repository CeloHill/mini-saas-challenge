import type { RequestHandler } from 'express';
import { ForbiddenError } from '../errors/app-error.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// CSRF check for the cookie session; clients without browser headers (curl) hold no victim cookie.
export function requireTrustedOrigin(trustedOrigins: readonly string[]): RequestHandler {
  const trusted = new Set(trustedOrigins);
  const reject = () => new ForbiddenError('Origem da requisição não permitida.', 'UNTRUSTED_ORIGIN');

  return (req, _res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();

    const site = req.get('sec-fetch-site');
    if (site === 'same-origin') return next();

    const origin = req.get('origin');
    if (origin !== undefined) {
      if (trusted.has(origin)) return next();
      throw reject();
    }
    if (site !== undefined && site !== 'none') throw reject();
    next();
  };
}
