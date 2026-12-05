import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { makeApp } from './helpers/app.js';

const app = makeApp();
const id = '64b7f0c2a1b2c3d4e5f60718';

describe('default deny', () => {
  const privateRoutes: Array<[string, string]> = [
    ['get', '/auth/me'],
    ['get', '/products'],
    ['get', '/products/stats'],
    ['get', `/products/${id}`],
    ['post', '/products'],
    ['put', `/products/${id}`],
    ['patch', `/products/${id}`],
    ['delete', `/products/${id}`],
    ['post', '/uploads/images'],
    ['post', '/chat'],
    ['get', '/chat/status'],
    ['get', '/chat/conversations'],
    ['get', `/chat/conversations/${id}/messages`],
    ['get', '/rota-que-nao-existe'],
  ];

  it.each(privateRoutes)('%s %s without a session returns 401', async (method, path) => {
    const res = await (request(app) as unknown as Record<string, (p: string) => request.Test>)[method]!(path);
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('public routes: health, login, register, logout and (in demo mode) the demo accounts', async () => {
    expect((await request(app).get('/health')).status).toBe(200);
    expect((await request(app).post('/auth/login').send({})).status).toBe(400);
    expect((await request(app).post('/auth/register').send({})).status).toBe(400);
    expect((await request(app).post('/auth/logout')).status).toBe(204);
    expect((await request(app).get('/demo/accounts')).status).toBe(200);
  });

  it('malformed JSON returns 400 with the error envelope and requestId', async () => {
    const res = await request(app).post('/auth/login').set('Content-Type', 'application/json').send('{"email":');
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ error: { code: 'INVALID_JSON' }, requestId: expect.any(String) });
    expect(res.headers['x-request-id']).toBe(res.body.requestId);
  });
});
