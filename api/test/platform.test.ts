import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env.js';
import { PasswordHasher } from '../src/modules/auth/password.js';
import { ProductModel } from '../src/modules/products/product.model.js';
import { seedDatabase, seedIfMissing } from '../src/scripts/seed-database.js';
import { runAsSystem } from '../src/shared/tenancy/tenant-context.js';
import { makeApp, productPayload, registerAdmin, withSession } from './helpers/app.js';
import { clearDatabase } from './helpers/db.js';

const app = makeApp();

beforeEach(clearDatabase);

describe('CSRF: writes must come from a trusted origin', () => {
  it.each([
    ['another site', { Origin: 'https://evil.example', 'Sec-Fetch-Site': 'cross-site' }],
    [
      'another port of the same host (same site, not same origin)',
      { Origin: 'http://localhost:4000', 'Sec-Fetch-Site': 'same-site' },
    ],
    ['a browser that sends no Origin', { 'Sec-Fetch-Site': 'cross-site' }],
    ['an opaque origin', { Origin: 'null' }],
  ])('refuses a write from %s', async (_label, headers) => {
    const admin = await registerAdmin(app);
    const res = await request(app).post('/products').set(withSession(admin)).set(headers).send(productPayload());
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('UNTRUSTED_ORIGIN');
  });

  it('refuses a cross-site login, so nobody can sign a victim into another account', async () => {
    const res = await request(app)
      .post('/auth/login')
      .set('Origin', 'https://evil.example')
      .send({ email: 'ana@exemplo.com', password: 'Senha@123' });
    expect(res.status).toBe(403);
  });

  it.each([
    ['the app itself, behind the proxy', { Origin: 'http://localhost:8080', 'Sec-Fetch-Site': 'same-origin' }],
    ['a trusted origin', { Origin: 'http://localhost:5173' }],
    ['a client that is not a browser', {}],
  ])('accepts a write from %s', async (_label, headers) => {
    const admin = await registerAdmin(app);
    const res = await request(app).post('/products').set(withSession(admin)).set(headers).send(productPayload());
    expect(res.status).toBe(201);
  });

  it('never blocks reads', async () => {
    const admin = await registerAdmin(app);
    const res = await request(app).get('/products').set(withSession(admin)).set('Origin', 'https://evil.example');
    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('session cookie over HTTPS', () => {
  it('is Secure and uses the __Host- prefix', async () => {
    const secureApp = makeApp({}, { SESSION_COOKIE_SECURE: true });
    const res = await request(secureApp)
      .post('/auth/register')
      .send({ name: 'Ana', email: 'ana@exemplo.com', password: 'Senha@123', companyName: 'Empresa A' });
    const header = (res.headers['set-cookie'] as unknown as string[])[0];
    expect(header).toMatch(/^__Host-session=/);
    expect(header).toMatch(/; Secure/);
  });
});

describe('demo accounts', () => {
  it('lists only the demo accounts that exist, and they sign in with the listed password', async () => {
    const before = await request(app).get('/demo/accounts');
    expect(before.status).toBe(200);
    expect(before.body.companies).toEqual([]);

    await seedDatabase(new PasswordHasher(4));
    const after = await request(app).get('/demo/accounts');
    expect(after.body.companies).toHaveLength(2);
    const account = after.body.companies[0].accounts[0];
    expect(account).toEqual({ name: expect.any(String), email: expect.any(String), role: 'admin' });

    const login = await request(app).post('/auth/login').send({ email: account.email, password: after.body.password });
    expect(login.status).toBe(200);
  });

  it('does not exist outside demo mode (it falls into default deny, like any unknown path)', async () => {
    const res = await request(makeApp({}, { DEMO_MODE: false })).get('/demo/accounts');
    expect(res.status).toBe(401);
    expect(res.body.password).toBeUndefined();
  });
});

describe('client errors raised by Express middlewares keep their 4xx status', () => {
  it('a missing uploaded image is a 404 in the error envelope', async () => {
    const res = await request(app).get('/uploads/0123456789abcdef01234567/missing.png');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('an unsupported charset is a 415, not a 500', async () => {
    const res = await request(app)
      .post('/auth/login')
      .set('Content-Type', 'application/json; charset=latin1')
      .send('{"email":"a@b.co","password":"x"}');
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('BAD_REQUEST');
  });
});

describe('login rate limit', () => {
  const limited = makeApp({}, { RATE_LIMIT_ENABLED: true });
  const login = (email: string, password: string) => request(limited).post('/auth/login').send({ email, password });

  beforeEach(async () => {
    await request(limited)
      .post('/auth/register')
      .send({ name: 'Ana', email: 'ana@exemplo.com', password: 'Senha@123', companyName: 'Empresa A' });
  });

  it('never counts successful logins', async () => {
    for (let attempt = 0; attempt < 15; attempt++) {
      expect((await login('ana@exemplo.com', 'Senha@123')).status).toBe(200);
    }
  });

  it('blocks repeated failures on one account without blocking other accounts', async () => {
    for (let attempt = 0; attempt < 10; attempt++) {
      expect((await login('ana@exemplo.com', 'errada123')).status).toBe(401);
    }
    const blocked = await login('ana@exemplo.com', 'errada123');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_REQUESTS');
    expect((await login('outra@exemplo.com', 'errada123')).status).toBe(401);
  });
});

describe('seed on start', () => {
  it('seeds an empty database once and never undoes later changes', async () => {
    const passwords = new PasswordHasher(4);
    expect(await seedIfMissing(passwords)).toBe(true);
    await runAsSystem('test', () => ProductModel.deleteMany({}));

    expect(await seedIfMissing(passwords)).toBe(false);
    expect(await runAsSystem('test', () => ProductModel.countDocuments())).toBe(0);
  });
});

describe('upload rate limit', () => {
  it('limits uploads per user, since each one writes to disk', async () => {
    const limited = makeApp({}, { RATE_LIMIT_ENABLED: true });
    const admin = await registerAdmin(limited);
    const upload = () =>
      request(limited).post('/uploads/images').set(withSession(admin)).attach('file', Buffer.from('x'), 'x.png');

    for (let attempt = 0; attempt < 60; attempt++) expect((await upload()).status).toBe(400);
    const blocked = await upload();
    expect(blocked.status).toBe(429);
    expect(blocked.body.error.code).toBe('TOO_MANY_REQUESTS');
  });
});

describe('environment rules', () => {
  const productionSecret = 'x'.repeat(32);

  it('without JWT_SECRET, each process gets its own random secret', () => {
    const first = parseEnv({ NODE_ENV: 'development' });
    const second = parseEnv({ NODE_ENV: 'development' });
    expect(first.jwtSecretGenerated).toBe(true);
    expect(first.JWT_SECRET).not.toBe(second.JWT_SECRET);
    expect(first.JWT_SECRET.length).toBeGreaterThanOrEqual(32);
  });

  it('rejects a short secret', () => {
    expect(() => parseEnv({ JWT_SECRET: 'short' })).toThrow(/at least 32/);
  });

  it('production requires a secret and refuses demo mode and the seed on start', () => {
    expect(() => parseEnv({ NODE_ENV: 'production' })).toThrow(/JWT_SECRET is required/);
    const production = { NODE_ENV: 'production', JWT_SECRET: productionSecret };
    expect(() => parseEnv({ ...production, DEMO_MODE: 'true' })).toThrow(/DEMO_MODE/);
    expect(() => parseEnv({ ...production, SEED_ON_START: 'true' })).toThrow(/SEED_ON_START/);
  });

  it('production defaults to Secure cookies and no demo mode; development to the opposite', () => {
    const production = parseEnv({ NODE_ENV: 'production', JWT_SECRET: productionSecret });
    expect(production).toMatchObject({ SESSION_COOKIE_SECURE: true, DEMO_MODE: false });
    const development = parseEnv({ NODE_ENV: 'development' });
    expect(development).toMatchObject({ SESSION_COOKIE_SECURE: false, DEMO_MODE: true });
  });
});
