import "./src/env.js";

/** @type {import("next").NextConfig} */
const config = {
  // Eigenständiges Paket für das Docker-Image, siehe Dockerfile.
  output: process.env.STANDALONE ? "standalone" : undefined,
  poweredByHeader: false,
  // Die Datenbank-Engine von Prisma lädt zur Laufzeit; Next findet sie nicht allein.
  outputFileTracingIncludes: { "/*": ["./generated/prisma/**/*"] },
  // eslint läuft über "bun run check".
  eslint: { ignoreDuringBuilds: true },
};

export default config;
