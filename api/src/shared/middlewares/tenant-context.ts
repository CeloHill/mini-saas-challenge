import type { RequestHandler } from 'express';
import { requireAuth } from '../auth/auth-context.js';
import { enterTenantScope } from '../tenancy/tenant-context.js';

export const tenantContext: RequestHandler = (req, _res, next) => {
  enterTenantScope({ companyId: requireAuth(req).companyId }, next);
};
