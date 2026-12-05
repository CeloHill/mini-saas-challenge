import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { withSession, makeApp, productPayload, registerAdmin, registerMember, type Session } from './helpers/app.js';
import { clearDatabase } from './helpers/db.js';

const app = makeApp();
// A valid 1x1 PNG.
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

let adminA: Session;
let adminB: Session;

beforeEach(async () => {
  await clearDatabase();
  adminA = await registerAdmin(app);
  adminB = await registerAdmin(app);
});

describe('POST /uploads/images', () => {
  it('admin uploads a PNG, gets a URL in the company folder and the image is served', async () => {
    const res = await request(app).post('/uploads/images').set(withSession(adminA)).attach('file', PNG, 'foto.png');
    expect(res.status).toBe(201);
    expect(res.body.url).toMatch(new RegExp(`^/uploads/${adminA.companyId}/[a-f0-9-]{36}\\.png$`));

    const served = await request(app).get(res.body.url);
    expect(served.status).toBe(200);
    expect(served.headers['content-type']).toBe('image/png');

    const product = await request(app)
      .post('/products')
      .set(withSession(adminA))
      .send(productPayload({ imageUrl: res.body.url }));
    expect(product.status).toBe(201);
  });

  it('rejects a non-image file, even with a .png extension', async () => {
    const res = await request(app)
      .post('/uploads/images')
      .set(withSession(adminA))
      .attach('file', Buffer.from('<svg onload="alert(1)"></svg>'), { filename: 'x.png', contentType: 'image/png' });
    expect(res.status).toBe(400);
  });

  it('rejects a file over 2 MB with 413', async () => {
    const big = Buffer.concat([PNG, Buffer.alloc(2 * 1024 * 1024)]);
    const res = await request(app).post('/uploads/images').set(withSession(adminA)).attach('file', big, 'grande.png');
    expect(res.status).toBe(413);
  });

  it('user cannot upload images (403)', async () => {
    const member = await registerMember(app, adminA.inviteCode!);
    const res = await request(app).post('/uploads/images').set(withSession(member)).attach('file', PNG, 'foto.png');
    expect(res.status).toBe(403);
  });

  it('a cut-off multipart body is a 400, not a 500', async () => {
    const res = await request(app)
      .post('/uploads/images')
      .set(withSession(adminA))
      .set('Content-Type', 'multipart/form-data; boundary=x')
      .send(
        '--x\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\nContent-Type: image/png\r\n\r\nabc',
      );
    expect(res.status).toBe(400);
  });

  it("the absolute URL of another company's image is refused too", async () => {
    const upload = await request(app).post('/uploads/images').set(withSession(adminA)).attach('file', PNG, 'foto.png');
    const res = await request(app)
      .post('/products')
      .set(withSession(adminB))
      .send(productPayload({ imageUrl: `http://localhost:8080${upload.body.url}` }));
    expect(res.status).toBe(400);
  });

  it('a company cannot use an image uploaded by another one', async () => {
    const upload = await request(app).post('/uploads/images').set(withSession(adminA)).attach('file', PNG, 'foto.png');
    const res = await request(app)
      .post('/products')
      .set(withSession(adminB))
      .send(productPayload({ imageUrl: upload.body.url }));
    expect(res.status).toBe(400);
  });
});
