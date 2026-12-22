import "./src/env.js";

import createNextIntlPlugin from "next-intl/plugin";

/** @type {import("next").NextConfig} */
const config = {
  // Eigenständiges Paket für das Docker-Image, siehe Dockerfile.
  output: process.env.STANDALONE ? "standalone" : undefined,
  poweredByHeader: false,
  // Die Datenbank-Engine von Prisma lädt zur Laufzeit; Next findet sie nicht allein.
  outputFileTracingIncludes: { "/*": ["./generated/prisma/**/*"] },
  // Nur für next/image nötig, das wir nicht verwenden.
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
  // eslint läuft über "bun run check".
  eslint: { ignoreDuringBuilds: true },
};

export default createNextIntlPlugin("./src/i18n/request.ts")(config);
