FROM node:22-bookworm-slim

WORKDIR /app

# Copy root dependency definitions
COPY package.json package-lock.json ./

# Install the root dependency tree.
# Debian Slim avoids the musl/native-binary issue seen with Alpine.
RUN npm ci

# Copy the worker code and shared application libraries
COPY services/paper-trading-worker/package.json ./services/paper-trading-worker/package.json
COPY services/paper-trading-worker/src ./services/paper-trading-worker/src
COPY lib ./lib
COPY database ./database
COPY types ./types

WORKDIR /app/services/paper-trading-worker

ENV NODE_ENV=production
ENV PORT=8787

EXPOSE 8787

# Restart only if the HTTP process stops responding. Loop freshness is exposed
# separately by /health and must not cause a live worker to be killed.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["npm", "start"]
