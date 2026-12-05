import { AsyncLocalStorage } from 'node:async_hooks';

export type TenantScope = { kind: 'tenant'; companyId: string } | { kind: 'system'; reason: string };

const storage = new AsyncLocalStorage<TenantScope>();

// Mongoose queries only run on await, so they must be awaited inside the context.
export function runAsSystem<T>(reason: string, fn: () => T | PromiseLike<T>): Promise<T> {
  return storage.run({ kind: 'system', reason }, async () => await fn());
}

export function runWithTenant<T>(scope: { companyId: string }, fn: () => T | PromiseLike<T>): Promise<T> {
  return storage.run({ kind: 'tenant', companyId: scope.companyId }, async () => await fn());
}

export function enterTenantScope(scope: { companyId: string }, next: () => void): void {
  storage.run({ kind: 'tenant', companyId: scope.companyId }, next);
}

export function getTenantScope(): TenantScope | undefined {
  return storage.getStore();
}
