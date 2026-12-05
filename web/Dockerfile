# syntax=docker/dockerfile:1
# Build context is the repository root: one lockfile covers both workspaces.

FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY web/package.json web/
RUN npm ci --workspace web --include-workspace-root --ignore-scripts
COPY web web
RUN npm run build -w web

# nginx serves the SPA and proxies /api and /uploads to the API.
FROM nginx:stable-alpine AS runtime
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/web/dist /usr/share/nginx/html
EXPOSE 80
