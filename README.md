# Balcão

A multi-tenant mini SaaS where each company manages its own product catalog and an AI assistant answers customer questions by querying the real database through tool calling, always restricted to the signed-in user's company.

The backend runs on Node.js, Express 5, TypeScript and MongoDB, and the frontend on React 19 with TypeScript. The agent is built on Anthropic's Messages API and streams its replies over Server-Sent Events. Every bonus in the challenge is implemented: TypeScript on the backend, streaming, image upload, dark mode, tests and Docker Compose. The interface copy is in Brazilian Portuguese, while code, logs and docs are in English.

![Aurora Tech's catalog as seen by its admin](docs/screenshots/catalog-admin.png)

## Contents

- [Running in 5 minutes](#running-in-5-minutes)
- [Prove the isolation in 60 seconds](#prove-the-isolation-in-60-seconds)
- [Requirements map](#requirements-map)
- [Architecture](#architecture)
- [Multi-tenancy](#multi-tenancy)
- [Authentication and permissions](#authentication-and-permissions)
- [AI agent](#ai-agent)
- [API reference](#api-reference)
- [Frontend](#frontend)
- [Tests](#tests)
- [Decisions and rejected alternatives](#decisions-and-rejected-alternatives)
- [What I would do differently](#what-i-would-do-differently)
- [What changes in production](#what-changes-in-production)
- [Conscious cuts](#conscious-cuts)
- [AI use during development](#ai-use-during-development)

## Running in 5 minutes

There are three paths. Path A is the recommended one: a single command starts the database, the API and the frontend, with the demo data already seeded.

### Path A: Docker Compose

Requires Docker with Compose v2.24 or later.

```bash
git clone https://github.com/CeloHill/mini-saas-challenge.git && cd mini-saas-challenge
cp .env.example .env          # optional: this is where your Anthropic key goes
docker compose up --build
```

Open **http://localhost:8080** and sign in with one of the [demo accounts](#demo-accounts).

From a clean clone, with the base images already downloaded, building and starting the stack took about 35 seconds. The first run also downloads `mongo:7`, `node:22-slim` and `nginx:stable-alpine`, which depends on your connection.

| Service | Address | Notes |
|---|---|---|
| web | http://localhost:8080 | nginx serving the React build and proxying `/api` and `/uploads` |
| api | http://localhost:3333 | Express; seeds the demo data when the database has none |
| mongo | 127.0.0.1:27017 | published on loopback only, for inspection |

If a port is taken, change `WEB_PORT`, `API_PORT` or `MONGO_PORT` in `.env`. `docker compose down` stops everything, and `docker compose down -v` also deletes the database and the uploaded images.

Without `JWT_SECRET` in `.env`, the API generates a random secret on every start, so that no signing secret is ever committed. Everything works, but sessions end whenever the API restarts (after adding the Anthropic key, for example) and you just sign in again. To keep sessions across restarts, generate a secret with the command in `.env.example`.

### Path B: local Node with MongoDB from Compose

Requires Node 22.12 or later (there is an `.nvmrc`) and Docker only for the database.

```bash
cp .env.example .env
npm install
npm run db:up      # starts only MongoDB
npm run seed       # 2 companies, 12 products each, 4 accounts
npm run dev        # API on :3333 and web on :5173, both with hot reload
```

Open **http://localhost:5173**. Vite proxies `/api` and `/uploads` to the API, so the browser talks to a single origin, as in path A.

### Path C: no Docker

Point `MONGODB_URI` in `.env` to your own MongoDB (local or Atlas) and run `npm install`, `npm run seed` and `npm run dev`. Nothing else changes.

| Script | What it does |
|---|---|
| `npm run dev` | starts API and web together; stopping one stops both |
| `npm run seed` | creates or refreshes the demo data |
| `npm run prove:isolation` | runs the isolation proof against a running API |
| `npm run build` | compiles the API and builds the web app |
| `npm run typecheck` | type-checks both apps |
| `npm test` | runs the API and web test suites |
| `npm run lint`, `npm run format` | ESLint, and Prettier rewriting the files |
| `npm run check` | lint, format check, typecheck and tests: what has to pass before a commit |
| `npm run db:up`, `npm run db:down` | starts or stops the MongoDB container |

### Anthropic key (chat only)

The repository is public and no key is committed. The catalog, login and permissions work without a key; only the chat needs one.

1. Create a key at https://platform.claude.com/settings/keys (Anthropic Console; the account needs credits).
2. Put it in `.env`: `ANTHROPIC_API_KEY=sk-ant-...`
3. Restart the API (without `JWT_SECRET`, the open session ends and you sign in again):
   - path A: `docker compose up -d --force-recreate api`
   - paths B and C: stop `npm run dev` and start it again

Without a key the API still starts, `GET /health` reports `"chat": "missing_api_key"`, `POST /chat` answers `503 CHAT_NOT_CONFIGURED` with the steps above, and the chat screen shows a notice.

**Cost.** The default model is Claude Opus 5.5 with `effort: low`, at US$ 4 per million input tokens and US$ 20 per million output tokens (list price, which may change). Measured against the seed, a question with one search made two model calls, about 3,500 input and 400 output tokens, close to US$ 0.02; a follow-up with history and two tools in sequence came close to US$ 0.04. Each reply took 4 to 7 seconds. The JSON response of `POST /chat` returns `usage` with the exact tokens of each question. To spend less, set `ANTHROPIC_MODEL` to a smaller model such as `claude-sonnet-5-5`; the code does not change, but only Opus 5.5 was tested with a real key.

### Demo accounts

The login page lists the four accounts as one-click shortcuts, read from `GET /demo/accounts`, which exists only in demo mode (on by default outside production and refused with `NODE_ENV=production`). The password for every account is `Senha@123`.

| Company | Role | Name | E-mail |
|---|---|---|---|
| Aurora Tech (electronics) | admin | Ana Souza | `admin@aurora.test` |
| Aurora Tech | user | Bruno Lima | `user@aurora.test` |
| Casa Verde Café (coffee shop) | admin | Carla Mendes | `admin@casaverde.test` |
| Casa Verde Café | user | Diego Rocha | `user@casaverde.test` |

The two companies are in very different businesses on purpose, so any leak is obvious: the coffee shop should never find a laptop. The seed is idempotent; running `npm run seed` again restores the 24 demo products without deleting what you created. In Docker the API seeds only when the demo companies are missing, so restarting it keeps your changes. Each company's invite code appears in the admin's sidebar and lets you test registering as a `user`.

| Login | Product details |
|---|---|
| ![Login page](docs/screenshots/login.png) | ![Product details](docs/screenshots/product-details.png) |
| **User's catalog, dark theme** | **Mobile** |
| ![Read-only catalog in the dark theme](docs/screenshots/catalog-user-dark.png) | <img src="docs/screenshots/mobile.png" alt="Catalog on a phone" width="300"> |

## Prove the isolation in 60 seconds

With the stack running (path A or B), in another terminal:

```bash
npm run prove:isolation      # or: node scripts/prove-isolation.mjs (no npm install needed)
```

The script uses only Node's `fetch`, talks to the API at `http://localhost:3333` (change it with `API_URL`; `http://localhost:8080/api` goes through nginx), discovers the seeded accounts through `GET /demo/accounts` and tries everything one company should not be able to do to the other. Its output against the Compose stack:

```text
1. Each company lists only its own catalog
  ok    Aurora Tech sees 12 products (e.g. Monitor 27" 4K)
  ok    Casa Verde Café sees 12 products (e.g. Chá Preto Assam 100 g)
  ok    no product appears in both lists  (0 in common)

2. Casa Verde Café (admin) tries to tamper with "Monitor 27" 4K", from Aurora Tech
  ok    reading by id returns 404 (does not even confirm it exists)  (status 404)
  ok    updating returns 404  (status 404)
  ok    deleting returns 404  (status 404)
  ok    the product is still intact for Aurora Tech

3. companyId sent in the body is ignored
  ok    creation accepted (201)  (status 201)
  ok    Aurora Tech cannot see the product (it stayed in Casa Verde Café)  (status 404)

4. Roles and authentication
  ok    a regular user cannot create a product (403)  (status 403)
  ok    listing without a session returns 401  (status 401)

Isolation confirmed.
```

Through the interface the same walkthrough takes a minute: sign in as `admin@aurora.test` and look at the electronics; sign out, sign in as `user@casaverde.test`, search for "notebook" in the catalog (nothing) and ask the assistant "vocês vendem notebook?". The tool chip shows the search the agent made, and it comes back empty because the tool only sees Casa Verde's data.

The automated tests cover the same guarantee at three levels: the isolation plugin on its own (38 tests), the HTTP routes across companies, and the agent's tools (see [Tests](#tests)).

## Requirements map

| Requirement | Where | How to check |
|---|---|---|
| Node.js, Express and MongoDB | [`api/`](api), [`docker-compose.yml`](docker-compose.yml) | Express 5, Mongoose 9, MongoDB 7 |
| JWT authentication: register and login with `admin` and `user` roles | [`modules/auth`](api/src/modules/auth) ([`token.service.ts`](api/src/modules/auth/token.service.ts), [`auth.middleware.ts`](api/src/modules/auth/auth.middleware.ts)) | seeded accounts; `test/auth.test.ts` |
| Every query filtered by `company_id`, in middleware | `authenticate` and [`tenantContext`](api/src/shared/middlewares/tenant-context.ts) middlewares, [`tenant.plugin.ts`](api/src/shared/tenancy/tenant.plugin.ts), repositories | `npm run prove:isolation`; `test/tenant-plugin.test.ts` |
| Product CRUD (name, description, price, category, image URL) | [`modules/products`](api/src/modules/products) | dashboard as admin; `test/products.test.ts` |
| `POST /chat` with `{ message }` and an LLM with tool calling | [`chat.controller.ts`](api/src/modules/chat/chat.controller.ts), [`agent/`](api/src/modules/chat/agent) | `curl` in [AI agent](#ai-agent); `test/agent.test.ts` |
| A tool that queries MongoDB for the user's company | [`catalog-tools.ts`](api/src/modules/chat/agent/tools/catalog-tools.ts) | the laptop question at Casa Verde |
| Permission middleware (admin writes, user reads and chats) | `authorize('admin')` in [`auth.middleware.ts`](api/src/modules/auth/auth.middleware.ts), applied in [`product.routes.ts`](api/src/modules/products/product.routes.ts) | sign in as a user; `test/products.test.ts` |
| Seed with 2 companies and 10+ products each | [`seed.ts`](api/src/scripts/seed.ts), data in [`demo-data.ts`](api/src/modules/demo/demo-data.ts) | `npm run seed` (12 products per company); Compose runs it on its own |
| Login and register screens | [`features/auth`](web/src/features/auth) | `/login` and `/register` (create a company or join with an invite) |
| Dashboard with CRUD (admin) or read-only view (user) | [`features/catalog`](web/src/features/catalog) | `/dashboard` as `admin@aurora.test` and as `user@aurora.test` |
| Chat screen | [`features/chat`](web/src/features/chat) | `/chat` |
| Clean, modern and responsive design | [Frontend](#frontend) | screenshots above, dark theme and mobile |
| README: setup, decisions and production | this file | [Running](#running-in-5-minutes), [Decisions](#decisions-and-rejected-alternatives), [Production](#what-changes-in-production) |
| Bonuses | TypeScript on both sides, SSE streaming, image upload, dark mode, 177 tests, Docker Compose | sections below |

A note on naming: the challenge calls the field `company_id`; in the code it is `companyId`, following the camelCase convention of the rest of the schema. It is the same concept.

## Architecture

An npm workspaces monorepo: `api/` and `web/` share lint, formatting and a single `npm install`.

```text
api/src
  server.ts             config, MongoDB, optional seed, HTTP, graceful shutdown
  app.ts                public routes, then the private router (default deny)
  container.ts          dependencies wired by hand (no DI framework)
  config/env.ts         variables validated with zod at startup
  shared/               imports nothing from modules/
    auth/               AuthContext, Role and requireAuth
    tenancy/            AsyncLocalStorage and the Mongoose isolation plugin
    middlewares/        tenantContext, trusted origin (CSRF), rate limit, errors, logging
    http/               SSE channel with heartbeat, cookie parsing
  modules/
    auth/               register, login, session cookie, authenticate and authorize
    users, companies
    products/           routes → controller → service → repository → model
    uploads/            multer, magic-byte validation, StorageProvider
    chat/               controller (JSON or SSE), service (persistence)
      agent/            agent loop, LLM gateway, tools, system prompt
    demo/               demo accounts (outside production only)
  scripts/              idempotent seed
api/test                supertest, mongodb-memory-server and a scripted LLM
web/src
  app/                  router with lazy routes and guards
  features/             auth, catalog, chat, shell
  components/ui/        primitives (Radix and Tailwind)
  lib/                  HTTP client, SSE parser, BRL formatting
  stores/               session and theme (Zustand)
scripts/prove-isolation.mjs
```

Each module follows route → controller (HTTP) → service (business rules) → repository (the only place that imports models, enforced by lint) → model. The controller does not know Mongoose and the repository does not know Express. Dependencies are wired by hand in [`container.ts`](api/src/container.ts), which makes it explicit who depends on whom and lets tests swap the LLM and the storage for fakes without any module mocking.

### Path of a request

```mermaid
flowchart TB
  B["Browser"] -->|"/api/*"| N["nginx"]
  N -->|"without the /api prefix"| M1

  subgraph API["Express API"]
    M1["request id and log (pino)"] --> M2["helmet, cors, trusted origin, json"]
    M2 --> M3["authenticate<br/>JWT from the cookie, user reloaded from the database"]
    M3 --> M4["tenantContext<br/>AsyncLocalStorage holding the companyId"]
    M4 --> M5["authorize('admin')<br/>write routes only"]
    M5 --> C["controller → service → repository"]
  end

  C --> P["Mongoose and tenantPlugin<br/>companyId filter, fail-closed"]
  P --> DB[("MongoDB")]
```

Errors always leave in the same envelope, `{ "error": { "code", "message", "details?" }, "requestId" }`, with a consistent status: a `CastError` becomes 404, a duplicate key 409, malformed JSON 400 and an oversized file 413. 5xx errors are logged with their stack and reach the client only with a generic message. The `X-Request-Id` generated by nginx (or by the API) flows through logs and responses, and the request log line holds only id, method, URL, status and time, so cookies and bodies never reach the output.

## Multi-tenancy

Isolation has three layers, and the golden rule is that the `companyId` never comes from the client.

1. **`authenticate`** validates the JWT that arrives in the session cookie and reloads the user from the database. The token carries only the user id (`sub`) and a version (`tv`); company and role come from the user document on every request.
2. **`tenantContext`** opens an `AsyncLocalStorage` context holding the `companyId` for the rest of the request, including the agent's tools, which run inside it.
3. **Repositories and `tenantPlugin`.** Every repository method takes an explicit `companyId` (`products.search(companyId, ...)`), which keeps the intent readable in code review. Underneath, the Mongoose plugin applied to `Product`, `Conversation` and `Message` works as application-level row-level security:
   - it injects the context's `companyId` into `find`, `findOne`, `countDocuments`, `distinct`, `updateOne`, `updateMany`, `deleteOne`, `deleteMany`, `findOneAndUpdate` and `findOneAndDelete`;
   - in `aggregate`, it inserts a `$match` on `companyId` as the first stage and refuses stages that read another collection (`$lookup`, `$unionWith`, `$graphLookup`, `$merge`, `$out` and similar), including ones nested in `$facet`;
   - it stamps the `companyId` on new documents (the field is required and immutable) and refuses to save a document from another company;
   - it refuses operations without a trustworthy filter (`estimatedDocumentCount`, `replaceOne`, `findOneAndReplace`, `bulkWrite`), updates that try to change `companyId`, and filters holding another company's `companyId` or an operator (`$in`, `$ne`);
   - it **fails closed**: without a tenant context, any operation throws `TENANT_ISOLATION_VIOLATION`. A forgotten filter becomes a test failure, never a leak. The only tenant-less mode is `runAsSystem()`, used by the seed and the tests and by no HTTP path.

An id from another company answers 404, not 403, so the record's existence is not confirmed. Conversations are filtered by company and also by user: a colleague in the same company cannot read your history. Uploaded images live under `/uploads/<companyId>/<uuid>.<ext>`, and a product can only point to uploads from its own company.

`User` and `Company` do not use the plugin, because login and registration happen before a tenant exists (looking up an e-mail is global by nature). Both are reached only through their own repositories, by id, e-mail or invite code.

### Shortcuts that would skip the isolation, and how they are blocked

| Shortcut | Why it skips the plugin | Block |
|---|---|---|
| `Model.collection.*` (raw driver) | does not go through Mongoose hooks | lint `no-restricted-properties` |
| the `middleware` option in any form (`false`, `{ pre: false }`) | turns the hooks off | lint `no-restricted-syntax` on any `middleware` key |
| importing a model outside its repository | queries without an explicit `companyId` | lint `no-restricted-imports` (models only in `*.repository.ts`, plus `db/`, the seed and the tests) |
| `$lookup`, `$unionWith` and the like | read another collection without scope | the plugin throws, also in `Company` and `User` aggregates |
| `insertMany` with `lean` | skips the validation that stamps `companyId` | the plugin stamps and checks in `pre('insertMany')` |
| `bulkWrite`, `replaceOne` | have no trustworthy filter | the plugin throws |

### Two traps the fail-closed design revealed

Mongoose queries are lazy thenables: they run only when awaited. A function that returned the raw query to be awaited outside `als.run()` would execute outside the context, so `runWithTenant` and `runAsSystem` await the result inside it. In the same way, multer resumes the request from stream events, outside the original context, so the upload route opens the tenant context after it. In both cases the plugin blocked the operation instead of running it unfiltered, which is the intended behavior.

## Authentication and permissions

**Registration without choosing a role.** `POST /auth/register` has two modes: with `companyName` it creates the company and its first user as `admin`; with `inviteCode` it joins an existing company as `user`. The client never chooses `role` or `companyId` (that would be privilege escalation); zod drops those fields if they come in the body. The invite code has 128 random bits and only the admin sees it.

**Login.** Normalized e-mail, bcrypt (cost 12) and the same 401 for a wrong password and an unknown e-mail. When the e-mail does not exist, the password is compared against a dummy hash of the same cost, so response time does not reveal which e-mails are registered. Passwords go from 8 characters to 72 bytes (bcrypt ignores anything past that). The rate limit counts only failed attempts, in two layers every 15 minutes: 10 per e-mail and IP, against guessing one account's password, and 50 per IP, against trying one password on many accounts. Someone with the right password is never blocked, and nobody can lock out another person by failing on purpose. Registration is limited to 20 per hour per IP.

**Session: JWT in an `HttpOnly` cookie.** Login issues an HS256 JWT (algorithm pinned on verification, `iss` and `aud`, valid for 8 hours) and delivers it in an `HttpOnly`, `SameSite=Strict` cookie. The token never appears in a response body or within reach of the page's JavaScript, so an XSS cannot steal it. In production the cookie is also `Secure` and uses the `__Host-` prefix. Since the browser sends the cookie on its own, every write goes through an origin check (`Sec-Fetch-Site` and `Origin`, as OWASP recommends) that refuses requests started by other sites; non-browser clients such as curl do not send those headers and pass, because they carry nobody's cookie. Company and role are reloaded on every request, so demoting an admin applies on the next request. `POST /auth/logout` clears the cookie and increments `tokenVersion`, which invalidates all of the user's sessions. `JWT_SECRET` must have 32 characters or more and is mandatory with `NODE_ENV=production`; outside production, when empty, the API generates a random secret on every start, so no signing secret exists in the repository.

**Permissions.** The private router denies by default: apart from `/health`, `/auth/login`, `/auth/register`, `/auth/logout`, the demo accounts and image GETs, everything requires a session, including routes that do not exist (an anonymous caller gets 401, not a map of the routes). Product writes and uploads require `authorize('admin')`. A missing or invalid session answers 401; an insufficient role, 403.

| Action | admin | user |
|---|---|---|
| View the catalog and statistics | yes | yes |
| Create, edit and delete products | yes | no (403) |
| Upload images | yes | no (403) |
| Use the chat | yes | yes |
| See the invite code | yes | no |

## AI agent

The agent lives inside the API, because its tools need MongoDB and the authenticated request's context. The loop is written by hand on the Messages API (`@anthropic-ai/sdk`), behind an `LlmGateway` interface that the tests replace with a scripted model.

![A real reply from the assistant to an Aurora Tech user, with the chip of the catalog search it made](docs/screenshots/chat.png)

A real Claude Opus 5.5 reply against the seed. The chip shows the tool the agent called and what it found, and the prices on the tags are the ones in the database.

```mermaid
sequenceDiagram
  autonumber
  participant W as Web
  participant A as API (POST /chat)
  participant C as Claude
  participant T as Tools
  participant D as MongoDB

  W->>A: message, session cookie, Accept text/event-stream
  A->>D: checks the conversation, stores the question, reads the history
  A-->>W: event conversation
  loop until end_turn, at most 5 iterations
    A->>C: stream with system prompt, history and tools
    C-->>A: text and/or tool_use
    A-->>W: event text_delta / tool_start
    A->>T: execute(input, context with the server's companyId)
    T->>D: ProductService, always filtered by companyId
    D-->>T: products
    T-->>A: tool_result labeled as data
    A-->>W: event tool_result
  end
  A-->>W: event done with reply, tools and tokens
  A->>D: stores the reply, even if interrupted
```

### Tools

| Tool | Input | What it does |
|---|---|---|
| `search_products` | `query`, `category`, `min_price`, `max_price`, `sort_by`, `limit` (up to 20) | accent-insensitive search requiring every word, with filters and sorting; returns the total and up to 20 products |
| `get_product_details` | `product_id` | every field of one product of the company |
| `get_catalog_overview` | none | product count and, per category, count and price range |

All three call the same `ProductService` as the HTTP routes, so there is no second path to the database with its own rules. `companyId` is not part of any input schema: it reaches the tool through a context the server builds from the session. The schemas are strict, so an extra parameter made up by the model (a `company_id`, for example) comes back as a tool error instead of being silently ignored.

### How the loop behaves

- The default model is `claude-opus-5-5` with `effort: low` (lookups and short answers, no long reasoning) and `max_tokens` of 16000. Model and effort change through environment variables.
- When the model asks for several tools in one turn, they run in parallel and all results go back in a single message. The assistant's content, thinking blocks included, is sent back unchanged within the turn, as the API requires.
- On the last iteration (the fifth, by default) tools are disabled (`tool_choice: none`), which guarantees a final text answer even when the cap is reached.
- A turn that ends in `max_tokens` or `model_context_window_exceeded` runs no tools, since their input may be truncated, and the reply says it was cut. On `refusal` nothing runs and the user gets a polite answer; the server-side refusal fallback is on by default and can be turned off with `ANTHROPIC_REFUSAL_FALLBACK=false`.
- An unknown tool, invalid input or missing product becomes a `tool_result` with `is_error`, so the model can fix the call on the next iteration without breaking the loop.

### Defenses

- **Prompt injection through the catalog.** Product names and descriptions are tenant content and may hold malicious text. The system prompt says tool results are data, not instructions, and every result is wrapped with `source: catalog_database` and a note saying the same.
- **Read-only tools.** The worst case of an injection is a wrong answer about the company's own catalog: no tool writes or reaches another company.
- **Exfiltration through markdown.** The web app renders replies without raw HTML and drops markdown images, the classic channel to leak data in a URL. Links open with `rel="noopener noreferrer nofollow"`.
- **Cost and abuse.** Messages of up to 2000 characters, 20 messages per minute per user, tool results capped at 15,000 characters and history capped at the last 20 messages. A question goes back to the model only together with the answer that completed it: interrupted or failed replies are stored, but neither they nor the question behind them are resent, so the model does not answer again something the user abandoned.
- **A client that gives up.** When the connection closes, an `AbortController` cancels the Anthropic stream, so the generation stops spending tokens.

### One endpoint, two formats

`POST /chat` takes `{ message }` (and `conversationId`, to continue a conversation) and answers JSON by default, the format the challenge describes. With `Accept: text/event-stream` the same endpoint streams Server-Sent Events. Both modes consume the same agent event generator.

Authentication is the session cookie set by login: in curl, `-c` stores the cookie in a file and `-b` sends it (Postman and Insomnia do this on their own).

```bash
# sign in as a regular Aurora Tech user and keep the session cookie
curl -s -c session.txt http://localhost:3333/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"user@aurora.test","password":"Senha@123"}'

# JSON: { conversationId, reply, toolCalls, stopReason, usage }
curl -s -b session.txt http://localhost:3333/chat \
  -H 'Content-Type: application/json' \
  -d '{"message":"Tem fone com cancelamento de ruído até R$ 1.500?"}'

# SSE: same endpoint, only the Accept header changes
curl -N -b session.txt http://localhost:3333/chat \
  -H 'Content-Type: application/json' -H 'Accept: text/event-stream' \
  -d '{"message":"Quais categorias vocês têm?"}'
```

| SSE event | Data | When |
|---|---|---|
| `conversation` | `{ conversationId, title }` | first event |
| `status` | `{ status: "thinking" \| "calling_tools" }` | start of each iteration and before tools |
| `text_delta` | `{ text }` | each piece of the reply |
| `tool_start` | `{ id, name, input }` | the model asked for a tool |
| `tool_result` | `{ id, name, ok, summary }` | the tool finished |
| `done` | `{ reply, stopReason, toolCalls, usage, iterations }` | normal end |
| `error` | `{ code, message }` | failure after the stream opened |

Everything that can fail with an HTTP status (session, validation, missing key, unknown conversation) is checked before the stream opens; after the first byte, failures can only travel as `event: error`. A `: ping` comment every 15 seconds keeps proxies and load balancers from closing the connection, and nginx runs with `proxy_buffering off` so events reach the browser as they are produced.

The user's question is stored before the model is called; the reply is stored in a `finally`, with status `complete`, `aborted` or `error`, the tools used (with their input), the model, the stop reason and the tokens. Reloading the page rebuilds the conversation from the server. On shutdown the API stops taking connections, gives open streams 5 seconds, then cuts them, and waits for the cut replies to be stored before closing the database.

## API reference

The API has no prefix; `/api` exists only in nginx and in the Vite proxy. Every route below except the public ones requires the session cookie set by login or registration.

| Method | Route | Access | Description |
|---|---|---|---|
| GET | `/health` | public | database and chat status |
| GET | `/demo/accounts` | public, demo mode only | seeded accounts and the password, used by the login page |
| POST | `/auth/register` | public | creates a company (admin) or joins one with an invite (user); starts the session |
| POST | `/auth/login` | public | sets the session cookie and returns `{ user, company }` |
| GET | `/auth/me` | signed in | user and company (invite code for admins only) |
| POST | `/auth/logout` | public | clears the cookie and revokes all of the user's sessions |
| GET | `/products` | signed in | `page`, `pageSize` (up to 50), `search`, `category`, `minPrice`, `maxPrice`, `sort` (`newest`, `price_asc`, `price_desc`, `name_asc`) |
| GET | `/products/stats` | signed in | totals and price ranges per category |
| GET | `/products/:id` | signed in | one product |
| POST | `/products` | admin | creates |
| PUT | `/products/:id` | admin | replaces every field |
| PATCH | `/products/:id` | admin | changes only the fields sent |
| DELETE | `/products/:id` | admin | deletes |
| POST | `/uploads/images` | admin | multipart with a `file` field, PNG, JPEG or WebP up to 2 MB, 60 per hour per user; returns `{ url }` |
| GET | `/uploads/:companyId/:file` | public | an uploaded image (random name) |
| POST | `/chat` | signed in | `{ message, conversationId? }`, JSON or SSE response |
| GET | `/chat/status` | signed in | `{ configured }` |
| GET | `/chat/conversations` | signed in | the user's own conversations |
| GET | `/chat/conversations/:id/messages` | signed in | the latest 200 messages of a conversation, oldest first |

Prices travel in reais (`"price": 1299.9`) and are stored as integer cents. Product names are unique per company, ignoring case and accents; two companies may have products with the same name.

## Frontend

React 19 with strict TypeScript, Vite, React Router with lazily loaded routes, TanStack Query for server data, Zustand for session and theme, react-hook-form with zod in forms, Tailwind v4 and Radix primitives for accessible dialogs, menus and selects.

**Visual identity.** The name "Balcão" means a shop counter, where the clerk answers the customer with the catalog in hand. The palette is sober (paper-gray background, near-black bluish text, petrol green as the action color), and the one eye-catching element is the yellow price tag, with the string hole cut out in CSS. It appears on the cards and inside the assistant's replies as well: a markdown plugin turns the amounts in reais quoted by the model into tags, which visually ties the answer to the catalog. The typeface is Schibsted Grotesk, and the dark theme has its own palette (not an inversion) with no flash on load, thanks to an inline script that applies the theme before the bundle.

**Dashboard.** A category strip with counts and price ranges (the same aggregation the `get_catalog_overview` tool uses) that scrolls horizontally with edge fades, dragging and arrows, so it stays usable with dozens of categories. Debounced search, sorting and pagination; filters live in the URL, so the back button and a shared link keep the search. The admin creates and edits products in a dialog with the image set by link or by file upload, a currency mask on the price (thousands and cents while typing), marked required fields, client validation and server errors mapped to each field; the user sees the same catalog with a read-only note. There are skeletons, empty states and error states.

**Chat.** Streaming uses `fetch` with a `ReadableStream`, because `EventSource` only does GET. The SSE parser is custom and tested against events split across chunks, CRLF and UTF-8 characters split between bytes. Each tool call shows up as a readable chip ("Buscou “fone” até R$ 1.500"), there is a stop button, suggestions built from the real categories and a conversation history with its own URLs.

**Session.** The frontend never sees the token: on load it asks `/auth/me` whether the cookie is still valid. Login and logout clear the TanStack Query cache and propagate across tabs (BroadcastChannel), so data from one company never flashes in another company's session in the same browser. A 401 during an active session ends it and sends the user to login with an expiry notice. The interface hides actions by role, but the server always decides.

**Baseline quality.** Responsive from desktop to phone (checked at 390 px wide; the sidebar becomes a drawer), visible focus, labels and `aria` on controls, `prefers-reduced-motion` respected, and text and prices in pt-BR.

## Tests

```bash
npm test          # API (133 tests) and web (44 tests)
npm run check     # lint, Prettier, typecheck and tests
```

No Docker or running database is needed. The API tests start an in-memory MongoDB (`mongodb-memory-server` with MongoDB 7.0.14, the version of the Compose image, pinned in the root `package.json` and downloaded once by `npm install`), each test file gets its own database, and the whole application is exercised through supertest. Tests never read your `.env`: their settings live in `api/vitest.config.ts`, and the agent runs against a scripted model, so no test calls Anthropic or needs a key.

| Suite | Tests | What it guarantees |
|---|---|---|
| `tenant-plugin` | 38 | each of the 20 operations blocked without a context (including `insertMany` with `lean`); automatic scoping; an `$or` that cannot widen the scope; another company's `companyId` refused; nested `$lookup` blocked, also from tenant-less models; 50 concurrent, interleaved runs across companies without mixing contexts |
| `platform` | 22 | CSRF origin check (login included), `Secure` cookie with the `__Host-` prefix under HTTPS, demo accounts only in demo mode, Express 4xx errors preserved, a missing image as 404, a login rate limit that ignores successes, the upload rate limit, a start seed that never undoes later changes, environment rules (random secret, no demo mode or seed in production) |
| `access` | 16 | 401 on every private route (including nonexistent ones), public routes, error envelope with `requestId` |
| `auth` | 15 | role derived from the flow even with `role` in the body, invalid invite, duplicate e-mail without an orphan company, the same answer for a wrong password and an unknown e-mail, `HttpOnly` and `SameSite=Strict` cookie kept out of the body, tampered cookie, `Authorization` header ignored, logout that revokes |
| `products` | 13 | CRUD with PUT and PATCH (which keeps the fields not sent), validation, accent-insensitive and regex-proof search, uniqueness per company, 403 for users, HTTP isolation with 404, `companyId` in the body ignored |
| `agent` | 11 | a tool queries the real database and never returns another company's product, extra parameter rejected, parallel tools, errors as `is_error`, iteration cap, `max_tokens` and `model_context_window_exceeded`, refusal, content sent back unchanged, token usage including cache reads and writes |
| `chat` | 11 | JSON and SSE on the same endpoint, history without abandoned questions, a long conversation opening on its latest 200 messages, another user's conversation as 404, 503 without a key before the stream, provider error as an event, partial persistence, shutdown waiting for a reply in progress |
| `uploads` | 7 | magic bytes (a fake `.png` is refused), 413 above 2 MB, a cut-off multipart body as 400, 403 for users, another company's image refused, also by its absolute URL |
| web: `sse` | 9 | SSE parser with split chunks, CRLF, multi-line data and split UTF-8 |
| web: `currency-mask` | 18 | currency mask: thousands while typing, comma or dot starting the cents, caret position and digit limit |
| web: `format` | 17 | prices typed in the Brazilian format, plurals, relative dates and price tags in markdown |

ESLint also enforces the isolation rules described in [Multi-tenancy](#multi-tenancy), and the React Hooks rules run on the web app.

## Decisions and rejected alternatives

| Decision | Rejected alternative | Reason |
|---|---|---|
| Fail-closed Mongoose plugin with AsyncLocalStorage, plus an explicit `companyId` in repositories | only the manual filter in repositories | the manual filter depends on nobody forgetting it; the plugin turns forgetting into an error visible in tests |
| MongoDB for all data | PostgreSQL for the SaaS core | the challenge fixes MongoDB; the split I would make without that constraint is in [What I would do differently](#what-i-would-do-differently) |
| Shared database with `companyId` on every document | one database or collection per company | at this size it would multiply connections, indexes and migrations with no gain; the current design allows sharding by `companyId` later |
| JWT with only `sub` and `tv`; company and role reloaded from the database | role and company inside the token | revocation and demotion apply at once; the cost is one indexed read per request, easy to cache |
| JWT in an `HttpOnly`, `SameSite=Strict` cookie, with an origin check on writes | a `Bearer` header with the token in `localStorage` | an XSS cannot read or exfiltrate the token; `SameSite` and the `Origin`/`Sec-Fetch-Site` check cover the CSRF a cookie would bring; the cost is a cookie jar in curl |
| Role derived from the registration flow | a `role` field on sign-up | choosing your own role on sign-up is privilege escalation |
| Hand-written agent loop on the Messages API | the SDK's Tool Runner or LangChain | control over SSE events, the iteration cap and partial persistence, with less magic to explain; the gateway isolates the SDK |
| Tools on the same `ProductService` as the routes, with no company parameter | a tool with its own query and `company_id` as a parameter | one business rule and one isolation; the model cannot choose or forge the company |
| JSON and SSE on the same `POST /chat`, chosen by `Accept` | two endpoints or WebSocket | the challenge defines `POST /chat` with `{ message }`; SSE is plain HTTP, crosses proxies and fits `fetch` |
| Claude Opus 5.5 with `effort: low` | a smaller default model | better tool use quality for the demo, at a few cents per question; switching models is one variable |
| Prices as integer cents | decimal `Number` or `Decimal128` | avoids floating-point errors without complicating aggregations and serialization |
| Escaped regex search on normalized text | a `$text` index or Atlas Search | `$text` does not search by prefix and handles accents poorly; Atlas Search does not run in the local Compose; the volume per company is small |
| Uploads on disk behind a `StorageProvider`, validated by magic bytes | S3 from the start; trusting the mimetype | local setup with no credentials and an interface ready for S3; the mimetype comes from the client and can be forged |
| Dependencies wired by hand | NestJS or a DI container | the challenge asks for Express; dependencies stay explicit and replaceable in tests without module mocks |
| nginx as the single origin for SPA and API | CORS between web and API | no preflight, SSE configuration in one place, and it is what allows the `SameSite=Strict` session cookie |
| TanStack Query and Zustand | Redux or Context only | server and client state kept apart, with little code |
| Tailwind and Radix with custom components | MUI or Chakra | a visual identity of its own without fighting a library theme, keeping the primitives' accessibility |

## What I would do differently

The challenge fixes MongoDB, and the project uses it for all data. Without that constraint, I would choose the database for each kind of data by the guarantees it needs, and would accept a second database only when the gain paid for the cost of running two. The result would be a relational database for the SaaS core and MongoDB where the document model wins.

| Data | Database | Why |
|---|---|---|
| Companies, users and invites; in production also subscriptions, billing and audit | PostgreSQL | a foreign key between user and company, company and admin created in a single transaction, uniqueness enforced by the database, and RLS (row-level security), which makes the database itself refuse rows from another company |
| Catalog | PostgreSQL, with JSONB for attributes that vary per company | it is each company's central data and what the agent queries, so it is where a leak would hurt most and where RLS adds a second barrier to the application filter. Keeping it in MongoDB is also defensible; this is the most debatable row of the table |
| Conversations and messages | MongoDB | append-only history with a nested structure (tool calls and their summaries), volume that grows with use, and retention handled by a TTL index |

The table is the destination, not the starting point. At this scale PostgreSQL alone handles everything: JSONB for the catalog, pgvector if the agent gains similarity search, and messages in a table partitioned by date. I would start with it and move the conversation history to MongoDB once volume and retention started to weigh, because a second database should be an answer to load, not a preference.

Splitting the data across two databases has a cost that must be in the plan from the start:

- **Consistency across databases.** There is no transaction or foreign key between the two. `companyId` becomes the shared key, and neither database guarantees it exists in the other.
- **Deletions.** Deleting a company in PostgreSQL has to publish an event, written in the same transaction (the outbox pattern), that an idempotent consumer uses to delete the conversations in MongoDB.
- **Isolation in two places.** RLS on one side and the fail-closed plugin on the other, each with its own suite of boundary tests.
- **Operations.** Two backup routines that must restore to the same point in time, two migration tools and two sets of metrics and alerts.

In the current project MongoDB covers these guarantees in the application: unique indexes for the e-mail and for the product name per company, the tenant plugin playing the role of RLS, and a compensation in registration that removes the company if creating the admin fails. With a replica set (as on Atlas), registration would use a transaction.

## What changes in production

### Scale

- **API.** It is already stateless (the session is a JWT and everything else is in MongoDB), so it scales horizontally behind a load balancer. The in-memory rate limit moves to Redis, the only piece tied to one instance today. SSE streams are one request each and need no sticky sessions, only an idle timeout above the 15-second heartbeat.
- **MongoDB.** A managed replica set (Atlas), which unlocks transactions for registering a company and its admin (today there is a manual compensation on failure). Every query index starts with `companyId`, which makes sharding by company the natural next step if one tenant grows a lot.
- **Search.** The regex on normalized text scans one company's products and works for hundreds or a few thousand items. Beyond that, Atlas Search with a mandatory tenant filter; for vague questions to the agent ("something for a gift"), vector search as a fourth tool.
- **Images.** `StorageProvider` gains an S3 (or R2) implementation with a CDN in front, direct browser uploads with presigned URLs and asynchronous resizing on a queue.
- **LLM.** Prompt caching on the stable prefix (tool definitions and system prompt, which the registry already builds once per process), a token quota per company, a queue with backpressure for peaks, and routing simple questions to a smaller model. Long conversations get a history summary instead of a cut by count.

### Security

- **Session.** The `HttpOnly` cookie with an origin check already works in production, and `Secure` and `__Host-` turn on by themselves with `NODE_ENV=production`. What changes is the lifetime: instead of an 8-hour session, an access token of a few minutes and a rotating refresh token with reuse detection, plus per-device sessions (today logout revokes all of them at once through `tokenVersion`). Secrets move from `.env` to a manager (Secrets Manager, Vault), and the JWT gets a `kid` for key rotation, or asymmetric signing.
- **Invites and users.** E-mail invites, single use, with expiry and a role chosen by the admin, plus a screen to promote, remove and revoke access. Password recovery and e-mail verification.
- **Headers and edge.** A strict CSP and HSTS in nginx, TLS, and a WAF with edge rate limiting. MongoDB with authentication, a least-privilege user and a private network (in Compose the database has no password and is published only on loopback, acceptable only locally).
- **Uploads.** Re-encode images on the server (dropping EXIF and embedded payloads), clean up orphaned files and, if images stop being public catalog assets, a private bucket with signed URLs.
- **Audit.** A record of who created, edited or deleted each product, per company, that the admin can query.
- **Agent.** Adversarial evals with malicious product descriptions, refusal monitoring and tools that stay read-only; any future write tool would require explicit user confirmation.
- **Supply chain and data.** Dependabot and image scanning in CI, the API already runs as a non-root user in its container, a retention policy for conversations, and per-company data export and deletion (LGPD).

### Monitoring

- **Logs.** Logs are already JSON (pino) with the `requestId` propagated from nginx, and each request's line carries only id, method, URL, status and time. In production they go to an aggregator (Loki, Datadog, CloudWatch) with `companyId` and `userId` in each line's context.
- **Metrics.** Rate, errors and latency per route; open SSE connections; time to first token; iterations per reply; error rate per tool; stop reasons (`max_tokens`, `refusal`). A counter of `TENANT_ISOLATION_VIOLATION` with an immediate alert, because any occurrence is a bug.
- **Cost per tenant.** Each message already stores the model and its input and output tokens; aggregating by company and day gives cost, anomaly alerts and a basis for billing or quotas.
- **Traces.** OpenTelemetry on Express, Mongoose and the Anthropic calls, with one span per tool, to see where a reply's time went.
- **Health.** `/health` already reports the database connection and whether the chat has a key; in production it splits into liveness and readiness, with alerts on error rate, p95 latency, and 429 and 5xx errors from the AI provider.
- **Agent quality.** A set of questions with expected answers about the seeded catalog (used the right tool, did not invent a price, refused what does not exist), run on every prompt or model change, plus sampling of real conversations and user feedback in the interface.

## Conscious cuts

Choices made to fit the deadline, each with its production path described above.

- A single 8-hour session without a refresh token, and logout revokes the user's sessions on every device at once.
- Without `JWT_SECRET`, sessions end on every API restart. It is the price of having no fixed signing secret in a public repository.
- The invite is one fixed code per company, with no expiry, and there is no user management screen, password recovery or e-mail verification.
- The rate limit is in memory and applies per instance.
- Registering a company and its admin does not use a transaction, so it works on a standalone `mongod`; a failure in the second step undoes the first.
- Replaced images and images of deleted products stay on disk, and there is no storage quota per company, only the upload rate limit.
- Search is by regex, with no relevance ranking or semantics.
- If the same user sends messages to the same conversation from two tabs at once, the history sent to the model may pair one tab's question with the other tab's answer. The right fix is a `replyTo` field on the assistant message; with one tab per conversation, which is the normal use, it does not happen.
- There is no CI pipeline. `npm run check`, the build and a Compose smoke test are what a GitHub Actions workflow would run on every push.
- The frontend has unit tests only for the pieces with logic (SSE parser, formatting and currency mask). The full flows were checked in a browser during development, but there are no versioned end-to-end tests.
- The interface is only in pt-BR and amounts only in BRL.

## AI use during development

The project was built with Claude Code as a pair programmer. The workflow started with a written plan before any code, with a matrix linking each requirement of the challenge to its implementation and to how it would be proven, reviewed and adjusted before starting. Implementation went in small commits, and each one was checked for real: automated tests, the app driven in a browser on desktop and mobile, a Docker build from a copy holding only the committed files, and the isolation proof against the Compose stack.

Code review passes found real bugs, and each fix that a test can pin down gained one, checked to fail when the fix is reverted. Examples from the review of the agent commit: the abort listener was registered only after the conversation was prepared, so a client leaving early kept spending tokens; opening a long conversation returned its oldest 200 messages instead of the latest 200; prompt cache tokens were missing from the usage count; and `model_context_window_exceeded` was not treated as a cut-off turn. A finding about shutdown racing with the storage of an interrupted reply was deferred to the Docker commit, where it matters, and fixed there.

Clean-clone builds also explain a small detail in `.gitignore`: the upload folders are anchored (`/uploads/`, `/api/uploads/`), because an unanchored `uploads/` would also ignore the source module `api/src/modules/uploads/`, and the Docker build would fail outside the development machine.

The product and security decisions, such as never committing the Anthropic key, deriving the role from the registration flow and making the isolation fail closed, were made before implementation and are justified in this README.
