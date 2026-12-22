FROM node:26-bookworm-slim AS base
# Prisma uses openssl to detect which engine it needs.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS build
COPY --from=oven/bun:1 /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY package.json bun.lock ./
COPY prisma ./prisma
RUN bun install --frozen-lockfile
COPY . .
RUN STANDALONE=1 SKIP_ENV_VALIDATION=1 bun run build
# Only the database tool, without the other dependencies. The "overrides" apply
# here too, otherwise vulnerabilities from old packages would come back.
RUN mkdir /migrate \
  && node -p "JSON.stringify({ overrides: require('/app/package.json').overrides })" > /migrate/package.json \
  && cd /migrate \
  && bun add --exact "prisma@$(node -p "require('/app/node_modules/prisma/package.json').version")"

FROM base
# Only node is needed at runtime. npm and yarn would just be attack surface.
RUN rm -rf /usr/local/lib/node_modules /opt/yarn-* \
  /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack \
  /usr/local/bin/yarn /usr/local/bin/yarnpkg
WORKDIR /app
ENV NODE_ENV=production \
  HOSTNAME=0.0.0.0 \
  PORT=3000 \
  DATABASE_URL=file:/data/ui.db \
  DATA_DIR=/data
COPY LICENSE ./
COPY --from=build /migrate /migrate
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/prisma ./prisma
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"
CMD ["sh", "-c", "node /migrate/node_modules/prisma/build/index.js migrate deploy --schema prisma/schema.prisma && exec node server.js"]
