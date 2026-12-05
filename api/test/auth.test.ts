import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { CompanyModel } from '../src/modules/companies/company.model.js';
import { EmailInUseError } from '../src/modules/users/user.errors.js';
import { UserRepository } from '../src/modules/users/user.repository.js';
import { runAsSystem } from '../src/shared/tenancy/tenant-context.js';
import { makeApp, registerAdmin, registerMember, sessionCookieFrom, withSession } from './helpers/app.js';
import { clearDatabase } from './helpers/db.js';

const app = makeApp();

beforeEach(clearDatabase);

function setCookieHeader(res: request.Response): string {
  const headers = res.headers['set-cookie'] as unknown as string[] | undefined;
  return headers?.find((header) => header.startsWith('session=')) ?? '';
}

describe('POST /auth/register', () => {
  it('creating a company makes the user admin and returns the invite code', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ name: 'Ana', email: 'Ana@Exemplo.com ', password: 'Senha@123', companyName: 'Loja da Ana' });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ name: 'Ana', email: 'ana@exemplo.com', role: 'admin' });
    expect(res.body.company).toMatchObject({ name: 'Loja da Ana', inviteCode: expect.any(String) });
    expect(res.body.user.passwordHash).toBeUndefined();
  });

  it('joining with an invite makes the user a regular user, even if role and companyId are sent', async () => {
    const admin = await registerAdmin(app);
    const other = await registerAdmin(app);
    const res = await request(app).post('/auth/register').send({
      name: 'Bruno',
      email: 'bruno@exemplo.com',
      password: 'Senha@123',
      inviteCode: admin.inviteCode,
      role: 'admin',
      companyId: other.companyId,
    });
    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('user');
    expect(res.body.user.companyId).toBe(admin.companyId);
    expect(res.body.company.inviteCode).toBeUndefined();
  });

  it('invalid invite returns 400', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ name: 'Bruno', email: 'b@exemplo.com', password: 'Senha@123', inviteCode: 'nao-existe' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_INVITE');
  });

  it('requires exactly one mode (new company or invite)', async () => {
    const none = await request(app)
      .post('/auth/register')
      .send({ name: 'Xavier', email: 'x@exemplo.com', password: 'Senha@123' });
    expect(none.status).toBe(400);
    expect(none.body.error.details[0].field).toBe('companyName');
    const both = await request(app)
      .post('/auth/register')
      .send({ name: 'Xavier', email: 'x@exemplo.com', password: 'Senha@123', companyName: 'Loja', inviteCode: 'B' });
    expect(both.status).toBe(400);
  });

  it('duplicate email returns 409 and leaves no orphan company', async () => {
    await request(app)
      .post('/auth/register')
      .send({ name: 'Ana', email: 'dup@exemplo.com', password: 'Senha@123', companyName: 'Empresa A' });
    const res = await request(app)
      .post('/auth/register')
      .send({ name: 'Ana 2', email: 'DUP@exemplo.com', password: 'Senha@123', companyName: 'Empresa B' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_IN_USE');
    const companies = await runAsSystem('test', () => CompanyModel.countDocuments());
    expect(companies).toBe(1);
  });

  it('a registration that loses the race on the unique index still answers EMAIL_IN_USE', async () => {
    const admin = await registerAdmin(app);
    const users = new UserRepository();
    const data = { companyId: admin.companyId, name: 'Ana', email: 'race@exemplo.com', passwordHash: 'x' };
    await users.create({ ...data, role: 'user' });
    // The pre-check in AuthService passed for both requests; only the index stops the second one.
    await expect(users.create({ ...data, role: 'user' })).rejects.toBeInstanceOf(EmailInUseError);
  });

  it('validates short password and invalid email with per-field details', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ name: 'A', email: 'invalido', password: '123', companyName: 'A' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const fields = res.body.error.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['email', 'password']));
  });
});

describe('POST /auth/login', () => {
  it('valid credentials set a session cookie that authenticates the next requests', async () => {
    await request(app)
      .post('/auth/register')
      .send({ name: 'Ana', email: 'ana@exemplo.com', password: 'Senha@123', companyName: 'Empresa A' });
    const res = await request(app).post('/auth/login').send({ email: 'ANA@exemplo.com', password: 'Senha@123' });
    expect(res.status).toBe(200);
    const me = await request(app).get('/auth/me').set('Cookie', sessionCookieFrom(res));
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('ana@exemplo.com');
  });

  it('wrong password and unknown email get the same response', async () => {
    await request(app)
      .post('/auth/register')
      .send({ name: 'Ana', email: 'ana@exemplo.com', password: 'Senha@123', companyName: 'Empresa A' });
    const wrongPassword = await request(app)
      .post('/auth/login')
      .send({ email: 'ana@exemplo.com', password: 'errada123' });
    const unknownEmail = await request(app)
      .post('/auth/login')
      .send({ email: 'ninguem@exemplo.com', password: 'Senha@123' });
    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.error).toEqual(unknownEmail.body.error);
    expect(setCookieHeader(wrongPassword)).toBe('');
  });
});

describe('session cookie', () => {
  it('is HttpOnly, SameSite=Strict, scoped to / and never echoed in the body', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ name: 'Ana', email: 'ana@exemplo.com', password: 'Senha@123', companyName: 'Empresa A' });
    const header = setCookieHeader(res);
    expect(header).toMatch(/; HttpOnly/);
    expect(header).toMatch(/; SameSite=Strict/);
    expect(header).toMatch(/; Path=\//);
    expect(header).toMatch(/; Max-Age=\d+/);
    expect(JSON.stringify(res.body)).not.toContain(sessionCookieFrom(res).slice('session='.length));
    expect(res.headers['cache-control']).toBe('no-store');
  });

  it('missing, malformed or tampered cookie returns 401', async () => {
    const admin = await registerAdmin(app);
    expect((await request(app).get('/auth/me')).status).toBe(401);
    expect((await request(app).get('/auth/me').set('Cookie', 'session=abc')).status).toBe(401);
    const tampered = `${admin.cookie.slice(0, -2)}xx`;
    const res = await request(app).get('/auth/me').set('Cookie', tampered);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  it('the old Authorization header is not a way in', async () => {
    const admin = await registerAdmin(app);
    const token = admin.cookie.slice('session='.length);
    expect((await request(app).get('/auth/me').set('Authorization', `Bearer ${token}`)).status).toBe(401);
  });

  it('logout clears the cookie and revokes the token (tokenVersion)', async () => {
    const admin = await registerAdmin(app);
    const res = await request(app).post('/auth/logout').set(withSession(admin));
    expect(res.status).toBe(204);
    expect(setCookieHeader(res)).toMatch(/^session=;.*Expires=Thu, 01 Jan 1970/);
    expect((await request(app).get('/auth/me').set(withSession(admin))).status).toBe(401);
  });

  it('logout without a session, or with a dead one, still answers 204', async () => {
    expect((await request(app).post('/auth/logout')).status).toBe(204);
    expect((await request(app).post('/auth/logout').set('Cookie', 'session=abc')).status).toBe(204);
  });

  it('/auth/me shows the invite code to admins only', async () => {
    const admin = await registerAdmin(app);
    const member = await registerMember(app, admin.inviteCode!);
    const asAdmin = await request(app).get('/auth/me').set(withSession(admin));
    const asMember = await request(app).get('/auth/me').set(withSession(member));
    expect(asAdmin.body.company.inviteCode).toBe(admin.inviteCode);
    expect(asMember.body.company.inviteCode).toBeUndefined();
  });
});
