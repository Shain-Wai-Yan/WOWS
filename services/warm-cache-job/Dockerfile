FROM node:22.23.4-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY services/warm-cache-job/package.json ./services/warm-cache-job/package.json
COPY services/warm-cache-job/src ./services/warm-cache-job/src
COPY lib ./lib
COPY database ./database
COPY types ./types

WORKDIR /app/services/warm-cache-job

CMD ["npm", "start"]
