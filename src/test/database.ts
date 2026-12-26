import { PrismaLibSql } from "@prisma/adapter-libsql";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { PrismaClient } from "../../generated/prisma/client";

const MIGRATIONS = join(import.meta.dir, "../../prisma/migrations");

/** An empty database of its own, set up by the real migrations. */
export async function emptyDatabase() {
  const folder = mkdtempSync(join(tmpdir(), "headscale-ui-test-"));
  const db = new PrismaClient({
    adapter: new PrismaLibSql(
      { url: pathToFileURL(join(folder, "ui.db")).href },
      { timestampFormat: "unixepoch-ms" },
    ),
  });
  const migrations = readdirSync(MIGRATIONS, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  for (const name of migrations) {
    const sql = readFileSync(join(MIGRATIONS, name, "migration.sql"), "utf8");
    for (const statement of sql.split(/;\s*$/m))
      if (statement.trim()) await db.$executeRawUnsafe(statement);
  }
  return {
    db,
    folder,
    remove: async () => {
      await db.$disconnect();
      rmSync(folder, { recursive: true });
    },
  };
}
