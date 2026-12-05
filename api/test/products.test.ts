import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  withSession,
  createProduct,
  makeApp,
  productPayload,
  registerAdmin,
  registerMember,
  type Session,
} from './helpers/app.js';
import { clearDatabase } from './helpers/db.js';

const app = makeApp();

let adminA: Session;
let userA: Session;
let adminB: Session;

beforeEach(async () => {
  await clearDatabase();
  adminA = await registerAdmin(app, 'Empresa A');
  userA = await registerMember(app, adminA.inviteCode!);
  adminB = await registerAdmin(app, 'Empresa B');
});

describe('product CRUD (admin)', () => {
  it('creates, reads, replaces (PUT), updates (PATCH) and deletes', async () => {
    const created = await createProduct(app, adminA, { name: 'Café Mantiqueira', price: 54.9 });
    expect(created).toMatchObject({ name: 'Café Mantiqueira', price: 54.9, currency: 'BRL' });

    const read = await request(app).get(`/products/${created.id}`).set(withSession(adminA));
    expect(read.status).toBe(200);
    expect(read.body.companyId).toBeUndefined();

    const replaced = await request(app)
      .put(`/products/${created.id}`)
      .set(withSession(adminA))
      .send(productPayload({ name: 'Café Mantiqueira 500 g', price: 99.5, imageUrl: null }));
    expect(replaced.status).toBe(200);
    expect(replaced.body).toMatchObject({ name: 'Café Mantiqueira 500 g', price: 99.5, imageUrl: null });

    const patched = await request(app).patch(`/products/${created.id}`).set(withSession(adminA)).send({ price: 89.9 });
    expect(patched.status).toBe(200);
    expect(patched.body).toMatchObject({ name: 'Café Mantiqueira 500 g', price: 89.9 });

    expect((await request(app).delete(`/products/${created.id}`).set(withSession(adminA))).status).toBe(204);
    expect((await request(app).get(`/products/${created.id}`).set(withSession(adminA))).status).toBe(404);
  });

  it('PATCH changes only the fields sent: the image survives a price change', async () => {
    const imageUrl = 'https://images.example.com/cafe.jpg';
    const created = await createProduct(app, adminA, { imageUrl });

    const patched = await request(app).patch(`/products/${created.id}`).set(withSession(adminA)).send({ price: 12.5 });
    expect(patched.status).toBe(200);
    expect(patched.body).toMatchObject({ price: 12.5, imageUrl });

    const cleared = await request(app).patch(`/products/${created.id}`).set(withSession(adminA)).send({ imageUrl: '' });
    expect(cleared.body.imageUrl).toBeNull();
  });

  it('an empty PATCH is a 400, not a silent no-op', async () => {
    const created = await createProduct(app, adminA);
    const res = await request(app).patch(`/products/${created.id}`).set(withSession(adminA)).send({});
    expect(res.status).toBe(400);
  });

  it('lists with accent-insensitive search, category filter, price range and pagination', async () => {
    await createProduct(app, adminA, { name: 'Café Etiópia', category: 'Cafés', price: 79.9 });
    await createProduct(app, adminA, { name: 'Café Mantiqueira', category: 'Cafés', price: 54.9 });
    await createProduct(app, adminA, { name: 'Caneca Esmaltada', category: 'Canecas', price: 69.9 });

    const search = await request(app).get('/products').query({ search: 'cafe etiopia' }).set(withSession(adminA));
    expect(search.body.items.map((p: { name: string }) => p.name)).toEqual(['Café Etiópia']);

    const byCategory = await request(app)
      .get('/products')
      .query({ category: 'cafes', sort: 'price_asc' })
      .set(withSession(adminA));
    expect(byCategory.body.items.map((p: { price: number }) => p.price)).toEqual([54.9, 79.9]);

    const byPrice = await request(app).get('/products').query({ maxPrice: 60 }).set(withSession(adminA));
    expect(byPrice.body.total).toBe(1);

    const page = await request(app).get('/products').query({ pageSize: 2, page: 2 }).set(withSession(adminA));
    expect(page.body).toMatchObject({ total: 3, page: 2, pageSize: 2, totalPages: 2 });
    expect(page.body.items).toHaveLength(1);
  });

  it('search with regex characters neither breaks nor injects an operator', async () => {
    await createProduct(app, adminA, { name: 'Notebook 14"' });
    const res = await request(app).get('/products').query({ search: '.*(' }).set(withSession(adminA));
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(0);
  });

  it('validates fields and responds 400 with details', async () => {
    const res = await request(app)
      .post('/products')
      .set(withSession(adminA))
      .send({ name: 'X', description: '', price: -1, category: '', imageUrl: 'javascript:alert(1)' });
    expect(res.status).toBe(400);
    const fields = res.body.error.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['name', 'description', 'price', 'category', 'imageUrl']));
  });

  it('a duplicate name in the same company returns 409, but another company can use the same name', async () => {
    await createProduct(app, adminA, { name: 'Caneca' });
    const dup = await request(app)
      .post('/products')
      .set(withSession(adminA))
      .send(productPayload({ name: 'caneca' }));
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('PRODUCT_NAME_TAKEN');
    await createProduct(app, adminB, { name: 'Caneca' });
  });

  it('per-category stats for the dashboard', async () => {
    await createProduct(app, adminA, { category: 'Cafés', price: 10 });
    await createProduct(app, adminA, { category: 'Cafés', price: 30 });
    await createProduct(app, adminA, { category: 'Chás', price: 20 });
    const res = await request(app).get('/products/stats').set(withSession(adminA));
    expect(res.body).toMatchObject({ totalProducts: 3, totalCategories: 2, minPrice: 10, maxPrice: 30 });
    expect(res.body.categories[0]).toMatchObject({ category: 'Cafés', count: 2, avgPrice: 20 });
  });
});

describe('role permissions', () => {
  it('user can list and read, but not create, edit or delete (403)', async () => {
    const product = await createProduct(app, adminA);
    expect((await request(app).get('/products').set(withSession(userA))).status).toBe(200);
    expect((await request(app).get(`/products/${product.id}`).set(withSession(userA))).status).toBe(200);

    const attempts = [
      request(app).post('/products').set(withSession(userA)).send(productPayload()),
      request(app).put(`/products/${product.id}`).set(withSession(userA)).send(productPayload()),
      request(app).patch(`/products/${product.id}`).set(withSession(userA)).send({ price: 1 }),
      request(app).delete(`/products/${product.id}`).set(withSession(userA)),
    ];
    for (const res of await Promise.all(attempts)) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }
  });
});

describe('isolation between companies', () => {
  it('company B cannot see, edit or delete products from company A (404)', async () => {
    const product = await createProduct(app, adminA, { name: 'Segredo da A' });

    const list = await request(app).get('/products').set(withSession(adminB));
    expect(list.body.total).toBe(0);

    const search = await request(app).get('/products').query({ search: 'segredo' }).set(withSession(adminB));
    expect(search.body.total).toBe(0);

    const attempts = [
      request(app).get(`/products/${product.id}`).set(withSession(adminB)),
      request(app).put(`/products/${product.id}`).set(withSession(adminB)).send(productPayload()),
      request(app).patch(`/products/${product.id}`).set(withSession(adminB)).send({ price: 1 }),
      request(app).delete(`/products/${product.id}`).set(withSession(adminB)),
    ];
    for (const res of await Promise.all(attempts)) expect(res.status).toBe(404);

    const intact = await request(app).get(`/products/${product.id}`).set(withSession(adminA));
    expect(intact.body).toMatchObject({ name: 'Segredo da A', price: 99.9 });
  });

  it('companyId sent in the body is ignored: the product stays in the company from the token', async () => {
    const created = await createProduct(app, adminA, { companyId: adminB.companyId, name: 'Tentativa' });
    expect((await request(app).get(`/products/${created.id}`).set(withSession(adminA))).status).toBe(200);
    expect((await request(app).get(`/products/${created.id}`).set(withSession(adminB))).status).toBe(404);
  });

  it('stats only count the requesting company', async () => {
    await createProduct(app, adminA);
    await createProduct(app, adminA);
    await createProduct(app, adminB);
    const statsB = await request(app).get('/products/stats').set(withSession(adminB));
    expect(statsB.body.totalProducts).toBe(1);
  });

  it('invalid id responds 404, not 500', async () => {
    expect((await request(app).get('/products/nao-e-um-id').set(withSession(adminA))).status).toBe(404);
  });
});
