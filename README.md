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

### Anthropic key (chat only)

No key is committed. The catalog, login and permissions work without one; only the chat needs it.

1. Create a key at https://platform.claude.com/settings/keys (the account needs credits).
2. Put it in `.env`: `ANTHROPIC_API_KEY=sk-ant-...`
3. Restart `npm run dev`.

Without a key the API still starts, `GET /health` reports `"chat": "missing_api_key"`, `POST /chat` answers `503 CHAT_NOT_CONFIGURED` and the chat screen shows a notice. The default model is `claude-opus-5-5` with `effort: low`; both can be changed with `ANTHROPIC_MODEL` and `ANTHROPIC_EFFORT`.

| Script | What it does |
|---|---|
| `npm run dev` | starts API and web together; stopping one stops both |
| `npm run seed` | creates or refreshes the demo data |
| `npm run build` | compiles the API and builds the web app |
| `npm run typecheck` | type-checks both apps |
| `npm test` | runs the API and web test suites |
| `npm run lint`, `npm run format` | ESLint, and Prettier rewriting the files |
| `npm run check` | lint, format check, typecheck and tests: what has to pass before a commit |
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
| `POST /chat` (`message`, optional `conversationId`) | signed in, admin or user |
| `GET /chat/status`, `GET /chat/conversations`, `GET /chat/conversations/:id/messages` | signed in, own conversations only |

`GET /demo/accounts` exists only in demo mode (`DEMO_MODE`, on by default outside production and refused in production). It lists the seeded accounts that exist in the database, for the login page shortcuts.

Every error answers with the same shape: `{ "error": { "code", "message", "details"? }, "requestId" }`. Every response carries an `X-Request-Id` header with the same id, which also appears in the API's JSON logs (pino), so a failure seen in the browser can be found in the logs. The logs hold only id, method, URL and status, never cookies or bodies.

## Authentication

- The JWT travels in an `HttpOnly`, `SameSite=Strict` cookie, so page scripts cannot read it.
- The token holds only the user id and a token version. Role and company are reloaded from the database on every request, so a role change applies immediately.
- Logout increments the token version, which revokes every token issued before it.
- The client never chooses its role or company: creating a company makes you its admin, an invite code makes you a user.
- Writes from untrusted browser origins are refused (CSRF), and passwords are hashed with bcrypt.
- Rate limits, in memory: 10 failed logins per account and 50 per IP every 15 minutes (only failures count, and the key includes the IP, so nobody can lock someone else out), 20 sign-ups per IP per hour and 20 chat messages per user per minute.

## Multi-tenant isolation

The challenge calls the tenant key `company_id`; in the code it is `companyId`, following JavaScript naming. Each request goes through three layers:

1. `authenticate` reads the user's `companyId` from the database, never from the request.
2. `tenantContext` stores that `companyId` in an `AsyncLocalStorage` context for the rest of the request.
3. A Mongoose plugin adds the `companyId` filter to every query, update, delete and aggregation on tenant data, and throws when there is no context (fail-closed). Moving a document to another company, bulk writes and `$lookup` into other collections are blocked too.

Repositories also pass `companyId` explicitly, so the plugin is a second line of defense. A product from another company answers 404, not 403, so its existence is not revealed.

ESLint blocks the known ways around the plugin: only repositories may import a model, and both `Model.collection` and the `middleware` option (which skips the plugin hooks) are errors.

## AI agent

The agent lives inside the API, because its tools need MongoDB and the authenticated request's context. The loop is written by hand on the Messages API (`@anthropic-ai/sdk`), behind an `LlmGateway` interface, so another provider or a scripted fake for tests plugs in without touching the loop.

```mermaid
sequenceDiagram
  autonumber
  participant W as Web
  participant A as API (POST /chat)
  participant C as Claude
  participant T as Tools
  participant D as MongoDB

  W->>A: message + session cookie + Accept text/event-stream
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
| `search_products` | `query`, `category`, `min_price`, `max_price`, `sort_by`, `limit` (up to 20) | accent-insensitive search requiring every word, with filters and sorting |
| `get_product_details` | `product_id` | every field of one product of the company |
| `get_catalog_overview` | none | product count and, per category, count and price range |

All three call the same `ProductService` as the HTTP routes, so there is no second path to the database. `companyId` is not part of any input schema: it reaches the tool through a context built by the server from the session. The schemas are strict, so an extra parameter made up by the model (a `company_id`, for example) comes back as a tool error instead of being silently ignored.

### How the loop behaves

- Tools requested in the same turn run in parallel and all results go back in a single message. The assistant's content, thinking blocks included, is sent back unchanged within the turn, as the API requires.
- On the last iteration tools are disabled (`tool_choice: none`), which guarantees a final text answer even when the cap is reached.
- A turn that ends in `max_tokens` or `model_context_window_exceeded` runs no tools, since their input may be truncated, and the reply says it was cut. On `refusal` nothing runs and the user gets a polite answer; the server-side refusal fallback is on by default and can be turned off with `ANTHROPIC_REFUSAL_FALLBACK=false`.
- An unknown tool, invalid input or missing product becomes a `tool_result` with `is_error`, so the model can fix the call on the next iteration.

### Defenses

- **Prompt injection through the catalog.** Product names and descriptions are tenant content. The system prompt says tool results are data, not instructions, and every result is wrapped with `source: catalog_database` and a note saying the same.
- **Read-only tools.** The worst case of an injection is a wrong answer about the company's own catalog: no tool writes or reaches another company.
- **Exfiltration through markdown.** The web app renders replies without raw HTML and drops markdown images, the classic channel to leak data in a URL. Links open with `rel="noopener noreferrer nofollow"`.
- **Cost and abuse.** Messages of up to 2000 characters, 20 messages per minute per user, tool results capped at 15,000 characters and history capped at the last 20 messages. A question goes back to the model only together with the answer that completed it, so an abandoned question is not answered again later.
- **A client that gives up.** When the connection closes, an `AbortController` cancels the Anthropic stream, so the generation stops spending tokens.

### One endpoint, two formats

`POST /chat` answers JSON by default, the format the challenge describes. With `Accept: text/event-stream` the same endpoint streams Server-Sent Events. Both consume the same agent event generator.

```bash
curl -s -c /tmp/session.txt -H 'Content-Type: application/json' \
  -d '{"email":"user@aurora.test","password":"Senha@123"}' http://localhost:3333/auth/login

# JSON: { conversationId, reply, toolCalls, stopReason, usage }
curl -s -b /tmp/session.txt -H 'Content-Type: application/json' \
  -d '{"message":"Do you have noise-cancelling headphones under R$ 1,500?"}' http://localhost:3333/chat

# SSE: same endpoint, only the Accept header changes
curl -N -b /tmp/session.txt -H 'Content-Type: application/json' -H 'Accept: text/event-stream' \
  -d '{"message":"Which categories do you have?"}' http://localhost:3333/chat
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

Everything that can fail with an HTTP status (session, validation, missing key, unknown conversation) is checked before the stream opens; after the first byte, failures can only travel as `event: error`. A `: ping` comment every 15 seconds keeps proxies from closing the connection.

The question is stored before the model is called; the reply is stored in a `finally`, with status `complete`, `aborted` or `error`, the tools used, the model, the stop reason and the tokens. Conversations are private to the user who started them, on top of the company filter.

## API layout

```
api/src/
  server.ts       loads the config, connects to MongoDB, starts HTTP, shuts down cleanly
  app.ts          middlewares, public and private routes, 404 and the error handler
  container.ts    wires repositories, services and controllers by hand
  config/         environment variables, validated at startup
  db/             MongoDB connection and index creation
  modules/        one folder per domain: auth, companies, users, products, chat, demo
  shared/         code used by every module: errors, middlewares, tenancy, validation
  scripts/        database seed
api/test/         API tests, run against an in-memory MongoDB
```

Inside a module the flow is route → controller (HTTP) → service (business rules) → repository (database).

## Tests

```bash
npm test
```

No Docker or running database is needed: the API tests start an in-memory MongoDB (`mongodb-memory-server` with MongoDB 7.0.14, the version of the compose image, pinned in the root `package.json` and downloaded once by `npm install`), and each test file gets its own database. Tests never read your `.env`; their settings live in `api/vitest.config.ts`, and the agent runs against a scripted fake model, so no Anthropic key is used.

| Suite | What it proves |
|---|---|
| `tenant-plugin` | every operation without a tenant context fails; filters, updates, aggregations and `$lookup` stay inside one company; 50 interleaved requests across companies never mix data |
| `products` | CRUD and validation; company B gets 404 on company A's products; a `companyId` in the body is ignored; users get 403 on writes |
| `access`, `auth` | every private route answers 401 without a session; registration roles, invite codes, cookie flags, logout revoking the token |
| `agent`, `chat` | the loop runs tools against the database, never returns another company's products, stops on refusals and cut-off turns; JSON and SSE replies, history, conversations private per user |
| `platform` | CSRF origin check, demo endpoint, login rate limit, environment rules |
| web `lib/` | SSE parser (chunks cut anywhere, even inside a UTF-8 character), currency mask, price tags, formatting |

## Frontend

Screens:

- **Login** and **register**: register either creates a company (you become its admin) or joins one with an invite code (you become a user).
- **Catalog**: category summary with counts and price ranges, search, category filter, sorting and pagination. Filters live in the URL, so a view can be reloaded or shared. Admins create, edit and delete products and see the company's invite code; users get a read-only catalog.
- **Assistant**: chat with the agent for both roles. Replies stream in as they are written, each tool call shows up as a chip with what it found, prices become price tags, and saved conversations are listed on the side. `/chat/:id` reopens a conversation from the server, and the footer shows whether the assistant is available.

How the session works in the browser:

- The page never sees the token. On load it calls `GET /auth/me` to learn who the cookie belongs to, and the route guards wait for that answer.
- Any 401 while signed in ends the session and sends the user back to login with a notice.
- Logging in or out clears every cached query, so data from a previous account never shows. Other open tabs follow the change through a `BroadcastChannel`.
- Hiding admin buttons is only for usability: the API checks the role on every write.

```
web/src/
  app/            router and route guards
  components/     brand and UI building blocks (buttons, inputs, dialogs, menus)
  features/       one folder per area: auth, catalog, chat, shell
  lib/            API client, SSE parser, formatting, currency mask
  stores/         session and theme state
```

In development Vite proxies `/api` to the API, so the browser talks to a single origin and the `SameSite=Strict` cookie goes along with no CORS.
