FROM node:22.23.4-bookworm-slim

WORKDIR /app
ENV NODE_ENV=production

# The pinned Database Tools release keeps restore compatibility explicit. Age
# is installed from Debian for non-interactive public-key encryption.
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates age tar gzip \
  && curl -fsSL https://fastdl.mongodb.org/tools/db/mongodb-database-tools-debian12-x86_64-100.13.0.tgz -o /tmp/tools.tgz \
  && tar -xzf /tmp/tools.tgz -C /tmp \
  && cp /tmp/mongodb-database-tools-*/bin/mongodump /usr/local/bin/mongodump \
  && cp /tmp/mongodb-database-tools-*/bin/mongorestore /usr/local/bin/mongorestore \
  && rm -rf /var/lib/apt/lists/* /tmp/*

COPY package.json package-lock.json ./
RUN npm ci
COPY database ./database
COPY lib/backup ./lib/backup
COPY services/database-backup-job ./services/database-backup-job

WORKDIR /app/services/database-backup-job
CMD ["npm", "start"]
