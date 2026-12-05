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

3. In one terminal, start the API:

   ```bash
   cd api
   npm install
   npm run dev
   ```

   The API runs at http://localhost:3333 and `GET /health` returns `{ "status": "ok", "database": "up" }`.

4. In another terminal, start the frontend:

   ```bash
   cd web
   npm install
   npm run dev
   ```

   Open http://localhost:5173. The page shows "API: online" when the frontend can reach the API.

## API layout

```
api/src/
  server.ts       loads the config, connects to MongoDB, starts HTTP, shuts down cleanly
  app.ts          builds the Express app: routes, 404 and the central error handler
  config/         environment variables, validated at startup
  db/             MongoDB connection
  shared/         code used by every module (errors, middlewares)
```

Every error answers with the same shape, `{ "error": { "code", "message" } }`. Expected errors are `AppError` subclasses with an HTTP status and a stable code; anything else becomes a generic 500 and is logged.
