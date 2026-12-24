import { existsSync } from "node:fs";

import { databasePath } from "./prisma/path.js";

// Prisma no longer reads .env itself.
if (existsSync(".env")) process.loadEnvFile(".env");

// Without "defineConfig", because the Docker image has Prisma in another folder.
/** @type {import("prisma").PrismaConfig} */
const config = {
  schema: "prisma/schema.prisma",
  datasource: process.env.DATABASE_URL
    ? { url: `file:${databasePath(process.env.DATABASE_URL)}` }
    : undefined,
};

export default config;
