#!/usr/bin/env node
// Proves tenant isolation against a running API (Docker or npm run dev): npm run prove:isolation
// API_URL defaults to http://localhost:3333. Signs in with the seeded demo accounts, listed in demo mode,
// and creates and deletes one temporary product in the second company.

const API = (process.env.API_URL ?? 'http://localhost:3333').replace(/\/$/, '');
let failures = 0;

// `session` is the cookie's name=value pair, sent as a browser would.
async function call(method, path, { session, body } = {}) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: {
      ...(session ? { Cookie: session } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : null };
}

function check(description, ok, detail = '') {
  if (!ok) failures++;
  console.log(`${ok ? '  ok  ' : '  FAIL'}  ${description}${detail ? `  (${detail})` : ''}`);
}

async function login(account, password) {
  const response = await call('POST', '/auth/login', { body: { email: account.email, password } });
  const session = response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .find((pair) => /^(__Host-)?session=/.test(pair));
  if (response.status !== 200 || !session) throw new Error(`login as ${account.email} failed (${response.status}).`);
  return session;
}

let demo;
try {
  const health = await call('GET', '/health');
  if (health.status !== 200) throw new Error(`API is down at ${API}`);
  demo = await call('GET', '/demo/accounts');
  if (demo.status !== 200) throw new Error('demo mode is off, so there are no demo accounts to sign in with');
  if (demo.body.companies.length < 2) throw new Error('the demo accounts are missing. Did you run the seed?');
} catch (error) {
  console.error(`Could not prepare the check against ${API}: ${error.message}`);
  process.exit(1);
}

const [first, second] = demo.body.companies;
const byRole = (company, role) => company.accounts.find((account) => account.role === role);
const firstAdmin = await login(byRole(first, 'admin'), demo.body.password);
const secondAdmin = await login(byRole(second, 'admin'), demo.body.password);
const secondUser = await login(byRole(second, 'user'), demo.body.password);

console.log(`\nAPI: ${API}\n\n1. Each company lists only its own catalog`);
const firstList = await call('GET', '/products?pageSize=50', { session: firstAdmin });
const secondList = await call('GET', '/products?pageSize=50', { session: secondAdmin });
const firstIds = new Set(firstList.body.items.map((p) => p.id));
const overlap = secondList.body.items.filter((p) => firstIds.has(p.id)).length;
check(
  `${first.name} sees ${firstList.body.total} products (e.g. ${firstList.body.items[0]?.name})`,
  firstList.status === 200,
);
check(
  `${second.name} sees ${secondList.body.total} products (e.g. ${secondList.body.items[0]?.name})`,
  secondList.status === 200,
);
check('no product appears in both lists', overlap === 0, `${overlap} in common`);

const target = firstList.body.items[0];
console.log(`\n2. ${second.name} (admin) tries to tamper with "${target.name}", from ${first.name}`);
const read = await call('GET', `/products/${target.id}`, { session: secondAdmin });
check('reading by id returns 404 (does not even confirm it exists)', read.status === 404, `status ${read.status}`);
const update = await call('PATCH', `/products/${target.id}`, { session: secondAdmin, body: { price: 1 } });
check('updating returns 404', update.status === 404, `status ${update.status}`);
const remove = await call('DELETE', `/products/${target.id}`, { session: secondAdmin });
check('deleting returns 404', remove.status === 404, `status ${remove.status}`);
const still = await call('GET', `/products/${target.id}`, { session: firstAdmin });
check(`the product is still intact for ${first.name}`, still.status === 200 && still.body.price === target.price);

console.log('\n3. companyId sent in the body is ignored');
const firstCompanyId = (await call('GET', '/auth/me', { session: firstAdmin })).body.company.id;
const created = await call('POST', '/products', {
  session: secondAdmin,
  body: {
    name: `Produto de teste ${Date.now()}`,
    description: 'Criado pelo script de prova de isolamento.',
    price: 9.9,
    category: 'Teste',
    companyId: firstCompanyId,
  },
});
check('creation accepted (201)', created.status === 201, `status ${created.status}`);
const leaked = await call('GET', `/products/${created.body?.id}`, { session: firstAdmin });
check(
  `${first.name} cannot see the product (it stayed in ${second.name})`,
  leaked.status === 404,
  `status ${leaked.status}`,
);
if (created.body?.id) await call('DELETE', `/products/${created.body.id}`, { session: secondAdmin });

console.log('\n4. Roles and authentication');
const forbidden = await call('POST', '/products', {
  session: secondUser,
  body: { name: 'Não deveria', description: 'x', price: 1, category: 'Teste' },
});
check('a regular user cannot create a product (403)', forbidden.status === 403, `status ${forbidden.status}`);
const anonymous = await call('GET', '/products');
check('listing without a session returns 401', anonymous.status === 401, `status ${anonymous.status}`);

console.log(failures === 0 ? '\nIsolation confirmed.\n' : `\n${failures} check(s) failed.\n`);
process.exit(failures === 0 ? 0 : 1);
