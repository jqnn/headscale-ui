FROM node:26-bookworm-slim AS base
# Prisma uses openssl to detect which engine it needs.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS build
COPY --from=oven/bun:1 /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app
COPY package.json bun.lock prisma.config.js ./
COPY prisma ./prisma
RUN bun install --frozen-lockfile
COPY . .
# The base path is a placeholder that server/start.mjs replaces on startup.
RUN BASE_PATH=/__hsui_base__ STANDALONE=1 SKIP_ENV_VALIDATION=1 bun run build \
  && mv .next/standalone /package \
  && mv .next/static /package/.next/static \
  && cp -r LICENSE server prisma prisma.config.js /package/ \
  && cd /package \
  && node server/base-path.mjs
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
COPY --from=build /migrate /migrate
COPY --from=build /package ./
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD ["node", "server/health.mjs"]
# Shown in the footer and in /api/info. Comes last so that a new number does not
# rebuild anything.
ARG VERSION=
ENV HSUI_VERSION=$VERSION
CMD ["node", "server/start.mjs"]
