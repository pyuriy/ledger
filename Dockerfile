FROM node:22-bookworm-slim AS build

WORKDIR /app

COPY package.json ./
RUN npm install

COPY index.html vite.config.ts tsconfig.json ./
COPY public ./public
COPY src ./src

RUN npm run build

FROM node:22-bookworm-slim

WORKDIR /app

COPY --from=build /app/dist ./dist
COPY server/index.mjs ./server/index.mjs

ENV STATIC_ROOT=/app/dist
ENV DATA_FILE=/data/ledger.json
ENV PORT=80

RUN mkdir -p /data

VOLUME /data
EXPOSE 80

CMD ["node", "server/index.mjs"]
