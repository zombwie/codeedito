# RustBuddy production image
FROM node:20-alpine AS deps
WORKDIR /app
COPY server/package.json ./server/package.json
RUN cd server && npm install --omit=dev --no-audit --no-fund

FROM node:20-alpine AS runtime
RUN apk add --no-cache tini
WORKDIR /app
ENV NODE_ENV=production

COPY --from=deps /app/server/node_modules ./server/node_modules
COPY server ./server
COPY web ./web
COPY marketing ./marketing
COPY scripts ./scripts

RUN addgroup -S rb && adduser -S -G rb rb && \
    mkdir -p /app/server/data && chown -R rb:rb /app
USER rb

EXPOSE 3000
ENV DB_PATH=/app/server/data/rustbuddy.db
ENTRYPOINT ["/sbin/tini","--"]
CMD ["node","server/src/index.js"]
