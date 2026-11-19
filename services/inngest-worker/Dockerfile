# Build context is the REPO ROOT:
#   docker build -f services/inngest-worker/Dockerfile -t wows-inngest-worker .

# ── Stage 1: Compile TypeScript worker bundle via esbuild ───────────────────
FROM node:22.23.4-bookworm-slim AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY lib ./lib
COPY database ./database
COPY types ./types
COPY services/inngest-worker/package.json ./services/inngest-worker/package.json
COPY services/inngest-worker/build.mjs ./services/inngest-worker/build.mjs
COPY services/inngest-worker/src ./services/inngest-worker/src

RUN node services/inngest-worker/build.mjs

# ── Stage 2: Minimal production runtime with lockfile-pinned dependencies ───
FROM node:22.23.4-bookworm-slim AS runner

WORKDIR /app/services/inngest-worker

# Use the lockfile build.mjs just regenerated from the root package-lock.json
# (not the possibly-stale copy in the build context) so runtime versions always
# match what the bundle was verified against.
COPY services/inngest-worker/package.json ./
COPY --from=builder /app/services/inngest-worker/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

COPY --from=builder /app/services/inngest-worker/dist ./dist
COPY services/inngest-worker/bootstrap.mjs ./bootstrap.mjs

# Build-time validation: verifies the compiled ESM bundle and all 5 Inngest
# function registrations load cleanly without requiring production secrets.
RUN node dist/index.mjs --check

ENV NODE_ENV=production
ENV PORT=8080
ENV INNGEST_APP_ID=wows-background-jobs
ENV INNGEST_SERVE_SCOPE=all

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "--enable-source-maps", "bootstrap.mjs"]

