# syntax=docker/dockerfile:1
# Build context is the repository root: one lockfile covers both workspaces.

FROM node:22-slim AS build
WORKDIR /app
# mongodb-memory-server is only for tests; skip its mongod download.
ENV MONGOMS_DISABLE_POSTINSTALL=1
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY web/package.json web/
RUN npm ci --workspace api --include-workspace-root --ignore-scripts
COPY api api
RUN npm run build -w api

FROM node:22-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY web/package.json web/
RUN npm ci --workspace api --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /app/api/dist api/dist
# The uploads volume inherits this owner, so the unprivileged user can write to it.
RUN mkdir -p api/uploads && chown node:node api/uploads
USER node
WORKDIR /app/api
EXPOSE 3333
CMD ["node", "dist/server.js"]
