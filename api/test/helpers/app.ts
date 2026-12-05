import type { Express } from 'express';
import request, { type Response } from 'supertest';
import { expect } from 'vitest';
import { createApp } from '../../src/app.js';
import { loadEnv, type Env } from '../../src/config/env.js';
import { buildContainer, type ContainerOverrides } from '../../src/container.js';

export const testEnv = loadEnv();

export function makeApp(overrides: ContainerOverrides = {}, env: Partial<Env> = {}): Express {
  return createApp(buildContainer({ ...testEnv, ...env }, { llm: null, ...overrides }));
}

export interface Session {
  cookie: string;
  userId: string;
  companyId: string;
  inviteCode?: string;
}

export function sessionCookieFrom(res: Response): string {
  const setCookie = res.headers['set-cookie'] as unknown as string[] | undefined;
  const cookie = setCookie?.map((header) => header.split(';')[0]!).find((pair) => pair.startsWith('session='));
  expect(cookie, 'response should set the session cookie').toBeDefined();
  return cookie!;
}

// supertest sends no Origin header, like any non-browser client.
export const withSession = (session: Session) => ({ Cookie: session.cookie });

let counter = 0;
const unique = () => `${Date.now().toString(36)}${(counter++).toString(36)}`;

export async function registerAdmin(app: Express, companyName = `Empresa ${unique()}`): Promise<Session> {
  const res = await request(app)
    .post('/auth/register')
    .send({ name: 'Admin Teste', email: `admin-${unique()}@test.dev`, password: 'Senha@123', companyName });
  expect(res.status).toBe(201);
  return {
    cookie: sessionCookieFrom(res),
    userId: res.body.user.id,
    companyId: res.body.company.id,
    inviteCode: res.body.company.inviteCode,
  };
}

export async function registerMember(app: Express, inviteCode: string): Promise<Session> {
  const res = await request(app)
    .post('/auth/register')
    .send({ name: 'Usuário Teste', email: `user-${unique()}@test.dev`, password: 'Senha@123', inviteCode });
  expect(res.status).toBe(201);
  return { cookie: sessionCookieFrom(res), userId: res.body.user.id, companyId: res.body.company.id };
}

export function productPayload(overrides: Record<string, unknown> = {}) {
  return {
    name: `Produto ${unique()}`,
    description: 'Descrição do produto de teste.',
    price: 99.9,
    category: 'Testes',
    imageUrl: 'https://example.com/imagem.jpg',
    ...overrides,
  };
}

export async function createProduct(app: Express, admin: Session, overrides: Record<string, unknown> = {}) {
  const res = await request(app).post('/products').set(withSession(admin)).send(productPayload(overrides));
  expect(res.status).toBe(201);
  return res.body as { id: string; name: string; price: number };
}
