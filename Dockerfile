# Direct Dokploy build. Set REQUIRE_LOCKFILE=1 for strict release builds.
FROM node:26-bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ARG REQUIRE_LOCKFILE=0
COPY package*.json ./
COPY scripts/ensure-lockfile.sh ./scripts/ensure-lockfile.sh
RUN sh scripts/ensure-lockfile.sh && npm ci --no-audit --no-fund
COPY tsconfig.json AGENTS.md ./
COPY apps ./apps
COPY rules ./rules
COPY packages ./packages
COPY tests ./tests
RUN npm run build && npm test && npm prune --omit=dev

FROM node:26-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/package.json /app/package-lock.json ./
COPY --from=build /app/AGENTS.md ./AGENTS.md
COPY --from=build /app/apps/api ./apps/api
COPY --from=build /app/apps/worker ./apps/worker
COPY --from=build /app/apps/preview ./apps/preview
COPY --from=build /app/rules ./rules
COPY --from=build /app/packages ./packages
COPY --from=build /app/dist ./dist
RUN mkdir -p /data && chown node:node /data
USER node
ENV NODE_ENV=production PORT=3000 DATA_DIR=/data
EXPOSE 3000 3001
CMD ["node","apps/api/main.ts"]
