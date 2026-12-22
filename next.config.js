import "./src/env.js";

import createNextIntlPlugin from "next-intl/plugin";

/** @type {import("next").NextConfig} */
const config = {
  // Self-contained package for the Docker image, see Dockerfile.
  output: process.env.STANDALONE ? "standalone" : undefined,
  poweredByHeader: false,
  // Prisma loads its database engine at runtime; Next does not find it on its
  // own.
  outputFileTracingIncludes: { "/*": ["./generated/prisma/**/*"] },
  // Only needed for next/image, which we do not use.
  outputFileTracingExcludes: {
    "next-server": ["./node_modules/sharp/**/*", "./node_modules/@img/**/*"],
  },
  // eslint runs through "bun run check".
  eslint: { ignoreDuringBuilds: true },
};

export default createNextIntlPlugin("./src/i18n/request.ts")(config);
