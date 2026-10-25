# Build context is the REPO ROOT, not this directory — the worker imports the
# shared pure modules from lib/stream/ so the browser and the worker can never
# disagree about how a symbol is routed or which shard owns it.
#
#   docker build -f services/stream-worker/Dockerfile -t wows-stream-worker .
FROM node:22.23.4-alpine

WORKDIR /app

# The repo layout is mirrored rather than flattened, so the worker's relative
# imports (../../../lib/stream/*) resolve inside the image exactly as they do in
# a checkout. Flattening would work only until someone adjusted a path.
COPY services/stream-worker/package.json ./services/stream-worker/package.json
COPY services/stream-worker/src ./services/stream-worker/src
COPY lib/stream ./lib/stream
COPY lib/observability ./lib/observability
COPY lib/market-engine/types.ts ./lib/market-engine/types.ts

WORKDIR /app/services/stream-worker

# Validate the shared runtime import graph during the build, before a broken
# image can reach the platform and repeatedly crash on startup.
RUN node --experimental-strip-types --disable-warning=ExperimentalWarning --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --input-type=module -e "await import('../../lib/stream/symbols.ts'); await import('../../lib/observability/prometheus.ts'); await import('./src/upstream.ts')"

# No dependency install step: the worker is deliberately dependency-free. Node 22
# supplies both the WebSocket client and the TypeScript stripping it needs, so
# there is no lockfile to honour and no node_modules layer to cache.

ENV PORT=8787
EXPOSE 8787

# Reports unhealthy if the process stops answering, so the platform restarts it
# rather than leaving a worker that accepts connections and never ticks.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["npm", "start"]
