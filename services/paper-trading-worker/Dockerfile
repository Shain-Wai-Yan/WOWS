FROM node:22-alpine

WORKDIR /app

# Copy root dependency definitions
COPY package.json package-lock.json ./

# Install dependencies (only production deps needed, but we can just ci for simplicity)
RUN npm ci

# Copy the worker code and shared lib/database directories
COPY services/paper-trading-worker/package.json ./services/paper-trading-worker/package.json
COPY services/paper-trading-worker/src ./services/paper-trading-worker/src
COPY lib ./lib
COPY database ./database
COPY types ./types

WORKDIR /app/services/paper-trading-worker

ENV PORT=8787
EXPOSE 8787

# Healthcheck ensures Northflank restarts it if it hangs
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["npm", "start"]
