# Multi-tenant Mini SaaS

A platform where companies register their products and an AI agent answers customer questions by querying real data from the database. Work in progress, built in steps.

## Structure

An npm workspaces monorepo: one `npm install` at the root installs both apps, and the root scripts run them.

- `api/`: Node.js backend with Express, TypeScript and MongoDB (Mongoose)
- `web/`: React frontend with TypeScript on Vite: React Router, TanStack Query, Tailwind CSS and Radix UI

## Running locally

Requires Node 22.12 or later and Docker (only for MongoDB). Every variable in `.env` has a working default, so copying the file is optional.

```bash
cp .env.example .env
npm install
npm run db:up      # MongoDB only, in Docker
npm run seed       # 2 companies, 12 products each, 4 accounts; safe to run again
npm run dev        # API on :3333 and web on :5173, both with hot reload
```

Open http://localhost:5173 and sign in with one of the demo accounts listed on the login page. To use your own MongoDB instead of Docker, set `MONGODB_URI` in `.env` and skip `npm run db:up`.

| Script | What it does |
|---|---|
| `npm run dev` | starts API and web together; stopping one stops both |
| `npm run seed` | creates or refreshes the demo data |
| `npm run build` | compiles the API and builds the web app |
| `npm run typecheck` | type-checks both apps |
| `npm run db:up`, `npm run db:down` | starts or stops the MongoDB container |

## Demo accounts

Password for every account: `Senha@123`. The login page lists them as one-click shortcuts.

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
| `GET /demo/accounts` | public, demo mode only |
| `GET /auth/me` | signed in |
| `GET /products` (`page`, `pageSize`, `search`, `category`, `minPrice`, `maxPrice`, `sort`) | signed in |
| `GET /products/stats`, `GET /products/:id` | signed in |
| `POST /products`, `PUT /products/:id`, `PATCH /products/:id`, `DELETE /products/:id` | admin |

`GET /demo/accounts` exists only in demo mode (`DEMO_MODE`, on by default outside production and refused in production). It lists the seeded accounts that exist in the database, for the login page shortcuts.

Every error answers with the same shape: `{ "error": { "code", "message", "details"? } }`.

## Authentication

- The JWT travels in an `HttpOnly`, `SameSite=Strict` cookie, so page scripts cannot read it.
- The token holds only the user id and a token version. Role and company are reloaded from the database on every request, so a role change applies immediately.
- Logout increments the token version, which revokes every token issued before it.
- The client never chooses its role or company: creating a company makes you its admin, an invite code makes you a user.
- Writes from untrusted browser origins are refused (CSRF), and passwords are hashed with bcrypt.

## Multi-tenant isolation

The challenge calls the tenant key `company_id`; in the code it is `companyId`, following JavaScript naming. Each request goes through three layers:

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
  modules/        one folder per domain: auth, companies, users, products, demo
  shared/         code used by every module: errors, middlewares, tenancy, validation
  scripts/        database seed
```

Inside a module the flow is route → controller (HTTP) → service (business rules) → repository (database).

## Frontend

Screens:

- **Login** and **register**: register either creates a company (you become its admin) or joins one with an invite code (you become a user).
- **Catalog**: category summary with counts and price ranges, search, category filter, sorting and pagination. Filters live in the URL, so a view can be reloaded or shared. Admins create, edit and delete products and see the company's invite code; users get a read-only catalog.

How the session works in the browser:

- The page never sees the token. On load it calls `GET /auth/me` to learn who the cookie belongs to, and the route guards wait for that answer.
- Any 401 while signed in ends the session and sends the user back to login with a notice.
- Logging in or out clears every cached query, so data from a previous account never shows. Other open tabs follow the change through a `BroadcastChannel`.
- Hiding admin buttons is only for usability: the API checks the role on every write.

```
web/src/
  app/            router and route guards
  components/     brand and UI building blocks (buttons, inputs, dialogs, menus)
  features/       one folder per area: auth, catalog, shell
  lib/            API client, formatting, currency mask
  stores/         session and theme state
```

In development Vite proxies `/api` to the API, so the browser talks to a single origin and the `SameSite=Strict` cookie goes along with no CORS.
