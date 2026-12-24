import { pathToFileURL } from "node:url";
import { PrismaLibSql } from "@prisma/adapter-libsql";

import { env } from "~/env";
import { PrismaClient } from "../../generated/prisma/client";
import { databasePath } from "../../prisma/path";

const createPrismaClient = () =>
  new PrismaClient({
    adapter: new PrismaLibSql(
      {
        url: pathToFileURL(databasePath(env.DATABASE_URL)).href,
        timeout: 5000,
      },
      // The format in which existing databases store times.
      { timestampFormat: "unixepoch-ms" },
    ),
    log: env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

const globalForPrisma = globalThis as unknown as {
  prisma: ReturnType<typeof createPrismaClient> | undefined;
};

export const db = globalForPrisma.prisma ?? createPrismaClient();

if (env.NODE_ENV !== "production") globalForPrisma.prisma = db;
