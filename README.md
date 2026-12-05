# Multi-tenant Mini SaaS

A platform where companies register their products and an AI agent answers customer questions by querying real data from the database. Work in progress, built in steps.

## Structure

- `api/`: Node.js backend with Express, TypeScript and MongoDB (Mongoose)
- `web/`: React frontend with TypeScript, served by Vite

## Running locally

Requires Node 22.12 or later and Docker (only for MongoDB).

1. Optionally create the environment file. Every variable has a working default:

   ```bash
   cp .env.example .env
   ```

2. Start MongoDB:

   ```bash
   docker compose up -d mongo
   ```

   To use your own MongoDB instead, set `MONGODB_URI` in `.env`.

3. In one terminal, install, seed the database and start the API:

   ```bash
   cd api
   npm install
   npm run seed
   npm run dev
   ```

   The API runs at http://localhost:3333. The seed can run any number of times.

4. In another terminal, start the frontend:

   ```bash
   cd web
   npm install
   npm run dev
   ```

   Open http://localhost:5173. The page shows "API: online" when the frontend can reach the API.

## Demo accounts

Password for every account: `Senha@123`

| Company | Admin | User |
|---|---|---|
| Aurora Tech (electronics) | admin@aurora.test | user@aurora.test |
| Casa Verde Café (coffee shop) | admin@casaverde.test | user@casaverde.test |

Quick check with curl: log in as each company and compare the catalogs.

```bash
curl -c /tmp/aurora.txt -H 'Content-Type: application/json' \
  -d '{"email":"admin@aurora.test","password":"Senha@123"}' http://localhost:3333/auth/login
curl -b /tmp/aurora.txt http://localhost:3333/products
```

## API

| Method and path | Access |
|---|---|
| `GET /health` | public |
| `POST /auth/register` | public: `companyName` creates a company and its admin; `inviteCode` joins one as user |
| `POST /auth/login`, `POST /auth/logout` | public |
| `GET /auth/me` | signed in |
| `GET /products` (`page`, `pageSize`, `search`, `category`, `minPrice`, `maxPrice`, `sort`) | signed in |
| `GET /products/stats`, `GET /products/:id` | signed in |
| `POST /products`, `PUT /products/:id`, `PATCH /products/:id`, `DELETE /products/:id` | admin |

Every error answers with the same shape: `{ "error": { "code", "message", "details"? } }`.

## Authentication

- The JWT travels in an `HttpOnly`, `SameSite=Strict` cookie, so page scripts cannot read it.
- The token holds only the user id and a token version. Role and company are reloaded from the database on every request, so a role change applies immediately.
- Logout increments the token version, which revokes every token issued before it.
- The client never chooses its role or company: creating a company makes you its admin, an invite code makes you a user.
- Writes from untrusted browser origins are refused (CSRF), and passwords are hashed with bcrypt.

## Multi-tenant isolation

Each request goes through three layers:

1. `authenticate` reads the user's `companyId` from the database, never from the request.
2. `tenantContext` stores that `companyId` in an `AsyncLocalStorage` context for the rest of the request.
3. A Mongoose plugin adds the `companyId` filter to every query, update, delete and aggregation on tenant data, and throws when there is no context (fail-closed). Moving a document to another company, bulk writes and `$lookup` into other collections are blocked too.

Repositories also pass `companyId` explicitly, so the plugin is a second line of defense. A product from another company answers 404, not 403, so its existence is not revealed.

## API layout

```
api/src/
  server.ts       loads the config, connects to MongoDB, starts HTTP, shuts down cleanly
  app.ts          middlewares, public and private routes, 404 and the error handler
  container.ts    wires repositories, services and controllers by hand
  config/         environment variables, validated at startup
  db/             MongoDB connection and index creation
  modules/        one folder per domain: auth, companies, users, products
  shared/         code used by every module: errors, middlewares, tenancy, validation
  scripts/        database seed
```

Inside a module the flow is route → controller (HTTP) → service (business rules) → repository (database).
