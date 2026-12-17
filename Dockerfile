FROM node:22-slim AS builder
WORKDIR /app
COPY package.json package-lock.json* tsconfig.base.json ./
COPY server/package.json ./server/
COPY web/package.json ./web/
RUN npm install
COPY shared ./shared
COPY server ./server
COPY web ./web
RUN npm run build

FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8788
ENV DATA_DIR=/app/data

# Optional: install `age` for encrypted daily SQLite hot backups
RUN apt-get update && apt-get install -y --no-install-recommends age ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json* ./
COPY server/package.json ./server/
COPY web/package.json ./web/
RUN npm install --omit=dev --workspace=server

COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/web/dist ./web/dist

RUN mkdir -p /app/data/backups
VOLUME ["/app/data"]
EXPOSE 8788

CMD ["node", "server/dist/server/src/index.js"]
