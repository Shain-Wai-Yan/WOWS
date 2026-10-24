FROM node:22.23.4-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY services/daily-news-job/package.json ./services/daily-news-job/package.json
COPY services/daily-news-job/src ./services/daily-news-job/src
COPY lib ./lib
COPY database ./database
COPY types ./types

WORKDIR /app/services/daily-news-job

CMD ["npm", "start"]
