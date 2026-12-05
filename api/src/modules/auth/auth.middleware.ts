import type { RequestHandler } from 'express';
import { requireAuth, type Role } from '../../shared/auth/auth-context.js';
import { ForbiddenError, InvalidTokenError, UnauthorizedError } from '../../shared/errors/app-error.js';
import type { UserRepository } from '../users/user.repository.js';
import type { SessionCookie } from './session-cookie.js';
import type { TokenService } from './token.service.js';

// Role and company come from the database, never from the token or the request body.
export function authenticate(deps: {
  cookie: SessionCookie;
  tokens: TokenService;
  users: UserRepository;
}): RequestHandler {
  return async (req, _res, next) => {
    const token = deps.cookie.read(req);
    if (!token) throw new UnauthorizedError();

    const claims = deps.tokens.verify(token);
    const user = await deps.users.findById(claims.sub);
    if (!user || user.tokenVersion !== claims.tv) throw new InvalidTokenError();

    req.auth = {
      userId: user.id,
      companyId: user.companyId,
      role: user.role,
      name: user.name,
      email: user.email,
    };
    next();
  };
}

const ROLE_GROUP_LABELS: Record<Role, string> = { admin: 'administradores', user: 'usuários' };

export function authorize(...roles: Role[]): RequestHandler {
  const message = `Apenas ${roles.map((role) => ROLE_GROUP_LABELS[role]).join(' ou ')} da empresa podem fazer isso.`;
  return (req, _res, next) => {
    if (!roles.includes(requireAuth(req).role)) throw new ForbiddenError(message);
    next();
  };
}
