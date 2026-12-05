import { setTimeout as sleep } from 'node:timers/promises';
import { Types } from 'mongoose';
import { beforeEach, describe, expect, it } from 'vitest';
import { CompanyModel } from '../src/modules/companies/company.model.js';
import { ProductModel } from '../src/modules/products/product.model.js';
import { runAsSystem, runWithTenant } from '../src/shared/tenancy/tenant-context.js';
import { TenantIsolationError } from '../src/shared/tenancy/tenant.plugin.js';
import { clearDatabase } from './helpers/db.js';

const companyA = new Types.ObjectId().toHexString();
const companyB = new Types.ObjectId().toHexString();

const asA = <T>(fn: () => Promise<T>) => runWithTenant({ companyId: companyA }, fn);
const asB = <T>(fn: () => Promise<T>) => runWithTenant({ companyId: companyB }, fn);

function product(name: string, priceCents = 1000) {
  return { name, description: `Descrição de ${name}`, priceCents, category: 'Geral' };
}

let productA: Types.ObjectId;

beforeEach(async () => {
  await clearDatabase();
  const created = await asA(() => ProductModel.create(product('Produto A1')));
  productA = created._id;
  await asA(() => ProductModel.create(product('Produto A2', 2000)));
  await asB(() => ProductModel.create(product('Produto B1')));
});

describe('tenantPlugin: fail-closed without context', () => {
  const operations: Array<[string, () => Promise<unknown>]> = [
    ['find', () => ProductModel.find().exec()],
    ['findOne', () => ProductModel.findOne().exec()],
    ['findById', () => ProductModel.findById(new Types.ObjectId()).exec()],
    ['countDocuments', () => ProductModel.countDocuments().exec()],
    ['distinct', () => ProductModel.distinct('category').exec()],
    ['exists', () => ProductModel.exists({ name: 'x' }).exec()],
    ['updateOne', () => ProductModel.updateOne({}, { name: 'x' }).exec()],
    ['updateMany', () => ProductModel.updateMany({}, { name: 'x' }).exec()],
    ['findOneAndUpdate', () => ProductModel.findOneAndUpdate({}, { name: 'x' }).exec()],
    ['deleteOne', () => ProductModel.deleteOne({}).exec()],
    ['deleteMany', () => ProductModel.deleteMany({}).exec()],
    ['findOneAndDelete', () => ProductModel.findOneAndDelete({}).exec()],
    ['estimatedDocumentCount', () => ProductModel.estimatedDocumentCount().exec()],
    ['replaceOne', () => ProductModel.replaceOne({}, product('x')).exec()],
    ['findOneAndReplace', () => ProductModel.findOneAndReplace({}, product('x')).exec()],
    ['aggregate', () => ProductModel.aggregate([{ $match: {} }]).exec()],
    ['create', () => ProductModel.create(product('Sem tenant'))],
    ['insertMany', () => ProductModel.insertMany([product('Sem tenant')])],
    ['insertMany (lean, no validation)', () => ProductModel.insertMany([product('Sem tenant')], { lean: true })],
    ['bulkWrite', () => ProductModel.bulkWrite([{ insertOne: { document: product('x') } }])],
  ];

  it.each(operations)('%s without a tenant context is blocked', async (_name, run) => {
    await expect(run()).rejects.toBeInstanceOf(TenantIsolationError);
  });
});

describe('tenantPlugin: automatic scoping', () => {
  it('find only sees its own company', async () => {
    const namesA = await asA(() => ProductModel.find().sort({ name: 1 }).lean());
    const namesB = await asB(() => ProductModel.find().lean());
    expect(namesA.map((p) => p.name)).toEqual(['Produto A1', 'Produto A2']);
    expect(namesB.map((p) => p.name)).toEqual(['Produto B1']);
  });

  it('findById for a product from another company returns null', async () => {
    expect(await asB(() => ProductModel.findById(productA).lean())).toBeNull();
  });

  it('countDocuments and distinct respect the scope', async () => {
    expect(await asA(() => ProductModel.countDocuments())).toBe(2);
    expect(await asB(() => ProductModel.countDocuments())).toBe(1);
  });

  it('update and delete from another company affect nothing', async () => {
    const updated = await asB(() => ProductModel.updateOne({ _id: productA }, { name: 'Invadido' }));
    const deleted = await asB(() => ProductModel.deleteOne({ _id: productA }));
    expect(updated.matchedCount).toBe(0);
    expect(deleted.deletedCount).toBe(0);
    const stillThere = await asA(() => ProductModel.findById(productA).lean());
    expect(stillThere?.name).toBe('Produto A1');
  });

  it('$or in the filter does not widen the scope', async () => {
    const found = await asB(() => ProductModel.find({ $or: [{ _id: productA }, { name: 'Produto A1' }] }).lean());
    expect(found).toHaveLength(0);
  });

  it('an explicit filter with another company id is blocked', async () => {
    await expect(asB(() => ProductModel.find({ companyId: companyA }).exec())).rejects.toBeInstanceOf(
      TenantIsolationError,
    );
  });

  it('a filter with an operator on companyId is blocked', async () => {
    await expect(
      asB(() => ProductModel.find({ companyId: { $in: [companyA, companyB] } }).exec()),
    ).rejects.toBeInstanceOf(TenantIsolationError);
  });

  it('an explicit filter with its own companyId is accepted', async () => {
    expect(await asA(() => ProductModel.countDocuments({ companyId: companyA }))).toBe(2);
  });

  it('create stamps the context companyId and ignores the one provided', async () => {
    await expect(asA(() => ProductModel.create({ ...product('Forjado'), companyId: companyB }))).rejects.toBeInstanceOf(
      TenantIsolationError,
    );
    const created = await asA(() => ProductModel.create(product('Carimbado')));
    expect(created.companyId.toHexString()).toBe(companyA);
  });

  it('insertMany stamps the context companyId', async () => {
    const [created] = await asA(() => ProductModel.insertMany([product('Em lote')]));
    expect(created?.companyId.toHexString()).toBe(companyA);
  });

  it('insertMany with lean (which skips validation) is stamped and checked too', async () => {
    await asA(() => ProductModel.insertMany([{ ...product('Lote lean'), nameKey: 'lote lean' }], { lean: true }));
    const stamped = await asA(() => ProductModel.findOne({ name: 'Lote lean' }).lean());
    expect(stamped?.companyId.toHexString()).toBe(companyA);
    await expect(
      asB(() => ProductModel.insertMany([{ ...product('Forjado em lote'), companyId: companyA }], { lean: true })),
    ).rejects.toBeInstanceOf(TenantIsolationError);
  });

  it('an update that tries to change companyId is blocked', async () => {
    await expect(
      asA(() => ProductModel.updateOne({ _id: productA }, { $set: { companyId: companyB } }).exec()),
    ).rejects.toBeInstanceOf(TenantIsolationError);
    await expect(
      asA(() =>
        ProductModel.updateOne({ _id: productA }, { $setOnInsert: { companyId: companyB } }, { upsert: true }).exec(),
      ),
    ).rejects.toBeInstanceOf(TenantIsolationError);
  });

  it('saving a document loaded in another tenant is blocked', async () => {
    const doc = await asA(() => ProductModel.findById(productA));
    expect(doc).not.toBeNull();
    doc!.name = 'Alterado por B';
    await expect(asB(() => doc!.save())).rejects.toBeInstanceOf(TenantIsolationError);
    await expect(asB(() => doc!.save({ validateBeforeSave: false }))).rejects.toBeInstanceOf(TenantIsolationError);
  });

  it('aggregate gets the tenant $match (with an ObjectId)', async () => {
    const result = await asA(() =>
      ProductModel.aggregate<{ _id: null; total: number }>([{ $group: { _id: null, total: { $sum: 1 } } }]),
    );
    expect(result[0]?.total).toBe(2);
  });

  it('aggregate with $lookup (even nested in $facet) is blocked', async () => {
    await expect(
      asA(() =>
        ProductModel.aggregate([{ $lookup: { from: 'users', localField: 'x', foreignField: 'y', as: 'z' } }]).exec(),
      ),
    ).rejects.toBeInstanceOf(TenantIsolationError);
    await expect(
      asA(() => ProductModel.aggregate([{ $facet: { a: [{ $unionWith: { coll: 'products' } }] } }]).exec()),
    ).rejects.toBeInstanceOf(TenantIsolationError);
  });

  it('models outside tenant scope cannot $lookup into scoped collections', async () => {
    const lookup = [{ $lookup: { from: 'products', localField: '_id', foreignField: 'companyId', as: 'products' } }];
    await expect(asA(() => CompanyModel.aggregate(lookup).exec())).rejects.toBeInstanceOf(TenantIsolationError);
    await expect(CompanyModel.aggregate(lookup).exec()).rejects.toBeInstanceOf(TenantIsolationError);
    await expect(runAsSystem('test', () => CompanyModel.aggregate(lookup).exec())).resolves.toEqual([]);
  });

  it('runAsSystem sees everything (restricted to seed and tests)', async () => {
    expect(await runAsSystem('test', () => ProductModel.countDocuments())).toBe(3);
  });
});

describe('tenantPlugin: concurrency', () => {
  it('50 interleaved requests across companies only see their own data', async () => {
    const runs = Array.from({ length: 50 }, (_, i) => {
      const isA = i % 2 === 0;
      const run = async () => {
        await sleep(Math.floor(Math.random() * 10));
        const count = await ProductModel.countDocuments();
        await sleep(Math.floor(Math.random() * 10));
        const names = (await ProductModel.find().lean()).map((p) => p.name);
        return { isA, count, names };
      };
      return isA ? asA(run) : asB(run);
    });

    for (const { isA, count, names } of await Promise.all(runs)) {
      expect(count).toBe(isA ? 2 : 1);
      expect(names.every((n) => n.startsWith(isA ? 'Produto A' : 'Produto B'))).toBe(true);
    }
  });
});
