import "server-only";

import { createClient } from "@libsql/client";
import { rm } from "node:fs/promises";
import { pathToFileURL } from "node:url";

import { getI18n } from "~/i18n/server";
import { family, type NewAddress } from "~/lib/address";
import type { Files, Owner } from "~/server/control/files";
import { Explained } from "~/server/explained";
import { hashOf } from "~/server/tar";

/** Working on Headscale's SQLite file without Headscale. */

const TRIES = 12;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Copies a database that Headscale is writing to. If two copies in a row are
 * the same, nothing has changed between them, and they show one single moment.
 */
export async function copyDatabase(
  files: Files,
  path: string,
  to: string,
): Promise<Owner | null> {
  let before: string | undefined;
  let failure: Error | undefined;
  for (let i = 0; i < TRIES; i++) {
    try {
      const owner = await files.read(path, to);
      if (!owner) return null;
      const parts = [await hashOf(to)];
      // What has not made it into the main file yet.
      for (const end of ["-wal", "-journal"]) {
        await rm(to + end, { force: true });
        if (await files.read(path + end, to + end))
          parts.push(end, await hashOf(to + end));
      }
      const now = parts.join(" ");
      if (now === before) return owner;
      before = now;
    } catch (error) {
      if (error instanceof Explained) throw error;
      // Docker gives up when a file gets shorter while it is being read.
      failure = error as Error;
    }
    await sleep(50 * i);
  }
  throw failure ?? new Explained((await getI18n()).t("errors.databaseBusy"));
}

/**
 * Checks a copy and puts everything into its main file. Returns the version of
 * Headscale that last used it, which it notes itself from 0.29 on.
 */
export async function finishCopy(file: string): Promise<string | null> {
  const copy = createClient({ url: pathToFileURL(file).href });
  try {
    const check = await copy.execute("PRAGMA quick_check");
    const verdict = check.rows[0]?.[0] as string;
    if (verdict !== "ok") throw new Error(verdict);
    const { rows } = await copy.execute("PRAGMA wal_checkpoint(TRUNCATE)");
    if (rows[0]?.[0] !== 0) throw new Error("the copy is locked");
    return await copy.execute("SELECT version FROM database_versions").then(
      (answer) => (answer.rows[0]?.[0] as string | undefined) ?? null,
      () => null,
    );
  } finally {
    copy.close();
  }
}

/** Changes addresses in a copy of the database, unless something has changed. */
export async function writeAddresses(
  file: string,
  id: string,
  changes: NewAddress[],
) {
  const copy = createClient({ url: pathToFileURL(file).href });
  try {
    for (const { from, to } of changes) {
      const column = `ip${family(from)}`;
      const { rowsAffected } = await copy.execute({
        sql: `UPDATE nodes SET ${column} = ? WHERE id = ? AND ${column} = ?
          AND NOT EXISTS (SELECT 1 FROM nodes WHERE ${column} = ?)`,
        args: [to, id, from, to],
      });
      if (rowsAffected !== 1)
        throw new Explained((await getI18n()).t("errors.ipConflict"));
    }
  } finally {
    copy.close();
  }
  await finishCopy(file);
}
