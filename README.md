# Multi-tenant Mini SaaS

A platform where companies register their products and an AI agent answers customer questions by querying real data from the database. Work in progress, built in steps.

## Structure

- `api/`: Node.js backend with Express
- `web/`: React frontend with TypeScript, served by Vite

## Running locally

Requires Node 22.12 or later.

In one terminal, start the API:

```bash
cd api
npm install
npm run dev
```

The API runs at http://localhost:3333 and `GET /health` returns `{ "status": "ok" }`.

In another terminal, start the frontend:

```bash
cd web
npm install
npm run dev
```

Open http://localhost:5173. The page shows "API: online" when the frontend can reach the API.
