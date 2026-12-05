import { Schema, Types, type Aggregate, type HydratedDocument, type Query } from 'mongoose';
import { AppError } from '../errors/app-error.js';
import { getTenantScope, type TenantScope } from './tenant-context.js';

// Row-level security for MongoDB: scopes every operation to the request's company, fail-closed.

export class TenantIsolationError extends AppError {
  constructor(reason: string) {
    super(500, 'TENANT_ISOLATION_VIOLATION', 'Operação bloqueada pelo isolamento entre empresas.', { reason });
  }
}

const SCOPED_QUERY_OPS = [
  'find',
  'findOne',
  'countDocuments',
  'distinct',
  'findOneAndUpdate',
  'findOneAndDelete',
  'updateOne',
  'updateMany',
  'deleteOne',
  'deleteMany',
] as const;

const FORBIDDEN_QUERY_OPS = ['estimatedDocumentCount', 'replaceOne', 'findOneAndReplace'] as const;

const UPDATE_OPS = new Set<string>(['findOneAndUpdate', 'updateOne', 'updateMany']);

const CROSS_COLLECTION_STAGES = new Set(['$lookup', '$graphLookup', '$unionWith', '$merge', '$out']);

const FIRST_POSITION_STAGES = new Set([
  '$geoNear',
  '$search',
  '$searchMeta',
  '$vectorSearch',
  '$collStats',
  '$indexStats',
  '$changeStream',
  '$documents',
]);

const FORBIDDEN_STAGES = new Set([...CROSS_COLLECTION_STAGES, ...FIRST_POSITION_STAGES]);

function requireScope(operation: string): TenantScope {
  const scope = getTenantScope();
  if (!scope) throw new TenantIsolationError(`${operation} ran without a tenant context`);
  return scope;
}

function sameId(a: unknown, b: string): boolean {
  if (a instanceof Types.ObjectId) return a.toHexString() === b;
  return typeof a === 'string' && a === b;
}

function mentionsCompanyId(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(mentionsCompanyId);
  if (value && typeof value === 'object' && !(value instanceof Types.ObjectId)) {
    return Object.entries(value).some(
      ([key, nested]) => key === 'companyId' || key.startsWith('companyId.') || mentionsCompanyId(nested),
    );
  }
  return false;
}

function findStage(value: unknown, stages: ReadonlySet<string>): string | undefined {
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findStage(item, stages);
      if (found) return found;
    }
    return undefined;
  }
  if (value && typeof value === 'object' && !(value instanceof Types.ObjectId)) {
    for (const [key, nested] of Object.entries(value)) {
      if (stages.has(key)) return key;
      const found = findStage(nested, stages);
      if (found) return found;
    }
  }
  return undefined;
}

export const tenantField = {
  companyId: {
    type: Schema.Types.ObjectId,
    ref: 'Company',
    required: true,
    immutable: true,
    index: true,
  },
} as const;

export function tenantPlugin(schema: Schema): void {
  if (!schema.path('companyId')) schema.add(tenantField);

  for (const op of SCOPED_QUERY_OPS) {
    schema.pre(op, function scopeQuery(this: Query<unknown, unknown>) {
      const scope = requireScope(op);
      if (scope.kind === 'system') return;

      const filter = this.getFilter();
      if (Object.hasOwn(filter, 'companyId') && !sameId(filter.companyId, scope.companyId)) {
        throw new TenantIsolationError(`${op}: filter has another company's companyId or an operator`);
      }

      if (UPDATE_OPS.has(op)) {
        const update = this.getUpdate();
        if (Array.isArray(update)) throw new TenantIsolationError(`${op}: pipeline updates are not allowed`);
        if (mentionsCompanyId(update)) throw new TenantIsolationError(`${op}: companyId cannot be changed`);
        if (this.getOptions().overwriteImmutable) {
          throw new TenantIsolationError(`${op}: overwriteImmutable is not allowed`);
        }
      }

      this.where('companyId').equals(new Types.ObjectId(scope.companyId));
    });
  }

  for (const op of FORBIDDEN_QUERY_OPS) {
    schema.pre(op, function forbidQuery() {
      if (requireScope(op).kind !== 'system') {
        throw new TenantIsolationError(`${op} is not supported on tenant-scoped collections`);
      }
    });
  }

  schema.pre('validate', function stampTenant(this: HydratedDocument<{ companyId?: Types.ObjectId }>) {
    const scope = requireScope('validate/save');
    if (scope.kind === 'system') return;
    if (this.isNew && !this.companyId) {
      this.companyId = new Types.ObjectId(scope.companyId);
      return;
    }
    if (!sameId(this.companyId, scope.companyId)) {
      throw new TenantIsolationError('document belongs to another company');
    }
  });

  // save() with validateBeforeSave: false skips the hook above.
  schema.pre('save', function assertTenant(this: HydratedDocument<{ companyId?: Types.ObjectId }>) {
    const scope = requireScope('save');
    if (scope.kind === 'system') return;
    if (!sameId(this.companyId, scope.companyId)) {
      throw new TenantIsolationError('document belongs to another company');
    }
  });

  // insertMany with lean: true skips validation, so it is stamped and checked here.
  schema.pre('insertMany', function stampInsertMany(docs: unknown) {
    const scope = requireScope('insertMany');
    if (scope.kind === 'system') return;
    for (const doc of Array.isArray(docs) ? docs : [docs]) {
      if (!doc || typeof doc !== 'object') continue;
      const record = doc as { companyId?: unknown };
      if (record.companyId == null) {
        record.companyId = new Types.ObjectId(scope.companyId);
      } else if (!sameId(record.companyId, scope.companyId)) {
        throw new TenantIsolationError('insertMany: document belongs to another company');
      }
    }
  });

  schema.pre('bulkWrite', function forbidBulkWrite() {
    if (requireScope('bulkWrite').kind !== 'system') {
      throw new TenantIsolationError('bulkWrite is not supported on tenant-scoped collections');
    }
  });

  schema.pre('aggregate', function scopeAggregate(this: Aggregate<unknown>) {
    const scope = requireScope('aggregate');
    if (scope.kind === 'system') return;

    const pipeline = this.pipeline();
    const forbidden = findStage(pipeline, FORBIDDEN_STAGES);
    if (forbidden) throw new TenantIsolationError(`aggregate: stage ${forbidden} is not allowed`);

    // Pipelines skip Mongoose casting, so the id must already be an ObjectId.
    pipeline.unshift({ $match: { companyId: new Types.ObjectId(scope.companyId) } });
  });
}

// For Company and User: a $lookup from them could still read every company's tenant data.
export function crossCollectionGuard(schema: Schema): void {
  schema.pre('aggregate', function guardCrossCollection(this: Aggregate<unknown>) {
    const stage = findStage(this.pipeline(), CROSS_COLLECTION_STAGES);
    if (stage && getTenantScope()?.kind !== 'system') {
      throw new TenantIsolationError(`aggregate: stage ${stage} reaches other collections`);
    }
  });
}
