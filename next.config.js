import "./src/env.js";

import createNextIntlPlugin from "next-intl/plugin";

/** @type {import("next").NextConfig} */
const config = {
  // Self-contained package for the Docker image, see Dockerfile.
  output: process.env.STANDALONE ? "standalone" : undefined,
  // In the Docker image this is a placeholder, see server/base-path.mjs.
  basePath: process.env.BASE_PATH,
  poweredByHeader: false,
  // Prisma loads its database engine at runtime; Next does not find it on its
  // own.
  outputFileTracingIncludes: { "/*": ["./generated/prisma/**/*"] },
  // Only needed for next/image, which we do not use.
  outputFileTracingExcludes: {
    "next-server": ["./node_modules/sharp/**/*", "./node_modules/@img/**/*"],
  },
  // Next only compresses API responses if their type is already set here.
  headers: async () => [
    {
      source: "/api/trpc/:path*",
      headers: [{ key: "Content-Type", value: "application/json" }],
    },
  ],
  // The pages themselves contain no data. Once prefetched, they stay valid for
  // a long time, and switching pages does not need the server.
  experimental: { staleTimes: { static: 3600, dynamic: 3600 } },
  // eslint runs through "bun run check".
  eslint: { ignoreDuringBuilds: true },
};

export default createNextIntlPlugin("./src/i18n/request.ts")(config);
