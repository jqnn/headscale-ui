import "server-only";

import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, rename, rm, stat } from "node:fs/promises";
import { basename, join } from "node:path";

import { env } from "~/env";
import { getI18n } from "~/i18n/server";
import type { Values } from "~/lib/config/document";
import { filesIn } from "~/lib/config/files";
import { absolute, controller, headscaleConfigPath } from "~/server/control";
import { db } from "~/server/db";
import { Explained } from "~/server/explained";
import { fetchVersion } from "~/server/headscale/version";
import { log } from "~/server/log";
import { keyFile } from "~/server/secrets";
import { getConnection, getSetting } from "~/server/settings";
import { uiVersion } from "~/server/version";
import {
  CONFIG,
  DATABASE,
  readManifest,
  writeArchive,
  type Manifest,
  type Reason,
  type Stored,
} from "./archive";
import { copyDatabase, finishCopy } from "./database";

export type Backup = { name: string; size: number } & Omit<Manifest, "files">;

/** This many of each kind stay, apart from those that someone asked for. */
const KEEP = 7;
const HOUR = 3600_000;

const WORK = ".work-";
/** What this interface has made itself, not what someone has uploaded. */
const OWN = "headscale-";
const ENDING = ".tar.gz";

const folder = () => join(env.DATA_DIR, "backups");
export const fileOf = (name: string) => join(folder(), basename(name));

/** Gives a place for copies on their way that is gone afterwards. */
export async function inWorkFolder<T>(work: (place: string) => Promise<T>) {
  await mkdir(folder(), { recursive: true, mode: 0o700 });
  // Left over if this interface was stopped in the middle of it.
  for (const name of await readdir(folder())) {
    const old = join(folder(), name);
    if (!name.startsWith(WORK)) continue;
    if (Date.now() - (await stat(old)).mtimeMs > HOUR)
      await rm(old, { recursive: true, force: true });
  }
  const place = await mkdtemp(join(folder(), WORK));
  try {
    return await work(place);
  } finally {
    await rm(place, { recursive: true, force: true });
  }
}

export type BackupAccess =
  | { state: "ok"; database: Manifest["database"] }
  | { state: "impossible"; reason: string };

/** Whether everything that matters is within reach. */
export async function backupAccess(values: Values): Promise<BackupAccess> {
  const { database } = filesIn(values);
  if (database === null) return { state: "ok", database: "postgres" };
  try {
    if (database && (await controller().files.size(database)) !== null)
      return { state: "ok", database: "sqlite" };
    const { t } = await getI18n();
    return {
      state: "impossible",
      reason: t("errors.databaseHidden", { path: database }),
    };
  } catch (error) {
    return { state: "impossible", reason: (error as Error).message };
  }
}

/** null: Headscale is not running. */
export const runningVersion = async (): Promise<string | null> => {
  const connection = await getConnection();
  return connection && fetchVersion(connection.url).catch(() => null);
};

/**
 * Puts everything Headscale and this interface need into one file. Only from
 * within `exclusive`, so that nothing changes in the meantime.
 */
export async function takeBackup({
  reason,
  by,
  values,
  asIs = false,
}: {
  reason: Reason;
  by: string | null;
  /** What config.yaml says right now. */
  values: Values;
  /** Also keep a state that does not work, so that it can come back. */
  asIs?: boolean;
}): Promise<Backup> {
  const { t } = await getI18n();
  const { files } = controller();
  const { database, key, others } = filesIn(values);
  const missing: string[] = [];

  const collect = async (place: string) => {
    const found: Stored[] = [];
    const keep = async (
      name: string,
      path: string,
      copy = (to: string) => files.read(path, to),
    ) => {
      const from = join(place, `${found.length}`);
      const owner = path ? await copy(from) : null;
      if (owner) found.push({ name, path: absolute(path), from, ...owner });
      return owner !== null;
    };
    const must = async (...file: Parameters<typeof keep>) => {
      if (!(await keep(...file)) && !asIs)
        throw new Explained(t("errors.fileMissing", { path: file[1] }));
    };
    await must(CONFIG, headscaleConfigPath());
    if (database !== null)
      await must(DATABASE, database, (to) => copyDatabase(files, database, to));
    await must(`headscale/${basename(key)}`, key);
    for (const path of others) {
      const taken = found.some((f) => f.name === `headscale/${basename(path)}`);
      const name = taken ? `${found.length}-${basename(path)}` : basename(path);
      if (!(await keep(`headscale/${name}`, path))) missing.push(path);
    }
    return found;
  };

  try {
    return await inWorkFolder(async (place) => {
      const found = await collect(place);
      const copy = found.find((f) => f.name === DATABASE);
      const version =
        copy &&
        (await finishCopy(copy.from).catch((error: Error) => {
          if (asIs) return null;
          throw new Explained(
            t("errors.databaseDamaged", { reason: error.message }),
          );
        }));
      const own = join(place, "ui.db");
      await db.$executeRawUnsafe(`VACUUM INTO '${own.replaceAll("'", "''")}'`);

      const createdAt = new Date().toISOString();
      const about: Manifest = {
        format: 1,
        createdAt,
        reason,
        by,
        headscale:
          version ??
          (await runningVersion()) ??
          (await getSetting("headscale.generation")) ??
          "",
        ui: uiVersion(),
        database: database === null ? "postgres" : "sqlite",
        files: found.map(({ from: _, ...file }) => file),
        missing,
      };
      const done = join(place, "done");
      await writeArchive(done, about, [
        ...found,
        { name: "ui/ui.db", from: own },
        ...(existsSync(keyFile())
          ? [{ name: "ui/secret.key", from: keyFile() }]
          : []),
      ]);
      const name = await freeName(OWN, createdAt);
      await rename(done, fileOf(name));
      await tidy(reason);
      const { size } = await stat(fileOf(name));
      return { name, size, ...about };
    });
  } catch (error) {
    if (error instanceof Explained) throw error;
    log.error("backup", "failed", { reason, error });
    throw new Explained(
      t("errors.backupFailed", { reason: (error as Error).message }),
    );
  }
}

/** A name that says when, for people who look into the folder. */
export async function freeName(kind: string, createdAt: string) {
  const time = createdAt.slice(0, 19).replaceAll(":", "-");
  const taken = await readdir(folder());
  for (let i = 1; ; i++) {
    const name = `${kind}${time}${i > 1 ? `-${i}` : ""}${ENDING}`;
    if (!taken.includes(name)) return name;
  }
}

/** Newest first. Also finds files that someone has copied into the folder. */
export async function listBackups(): Promise<Backup[]> {
  const names = await readdir(folder()).catch((): string[] => []);
  const found = await Promise.all(
    names
      .filter((name) => name.endsWith(ENDING) && !name.startsWith("."))
      .map(async (name) => {
        try {
          const { files: _, ...about } = await readManifest(fileOf(name));
          return { name, size: (await stat(fileOf(name))).size, ...about };
        } catch (error) {
          log.warn("backup", "file cannot be read", { name, error });
          return null;
        }
      }),
  );
  return found
    .filter((backup) => backup !== null)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Nobody looks after what happens on its own, so old ones have to go. */
async function tidy(reason: Reason) {
  if (reason === "manual") return;
  const same = (await listBackups()).filter(
    (backup) => backup.reason === reason && backup.name.startsWith(OWN),
  );
  for (const { name } of same.slice(KEEP)) await rm(fileOf(name));
}
