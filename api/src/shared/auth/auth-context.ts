import type { Request } from 'express';
import { UnauthorizedError } from '../errors/app-error.js';

export const ROLES = ['admin', 'user'] as const;
export type Role = (typeof ROLES)[number];

export interface AuthContext {
  userId: string;
  companyId: string;
  role: Role;
  name: string;
  email: string;
}

export function requireAuth(req: Request): AuthContext {
  if (!req.auth) throw new UnauthorizedError();
  return req.auth;
}
