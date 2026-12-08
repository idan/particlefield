# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# Build: compile the SvelteKit app to static files with Bun
# ---------------------------------------------------------------------------
FROM oven/bun:1.4-slim AS build
WORKDIR /app

# Install dependencies first so this layer is cached until the lockfile changes.
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .
RUN bun run build

# ---------------------------------------------------------------------------
# Runtime: serve the static build with nginx (no Node/Bun; the app is ~1 MB of files)
# ---------------------------------------------------------------------------
FROM nginx:1-alpine AS runtime

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/build /usr/share/nginx/html

EXPOSE 80

# Used by Docker and Coolify to know when the container is ready.
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
	CMD wget -q -O /dev/null http://127.0.0.1/healthz || exit 1
