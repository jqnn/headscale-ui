import "server-only";

import { createWriteStream } from "node:fs";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

import { env } from "~/env";
import { getI18n } from "~/i18n/server";
import { readValues, type Values } from "~/lib/config/document";
import { atLeast } from "~/lib/headscale-types";
import type { News } from "~/lib/news";
import { audit } from "~/server/audit";
import { exclusive, working } from "~/server/config/progress";
import { readState, restartAndWait } from "~/server/config/service";
import {
  controller,
  createApiKeyLocally,
  installedVersions,
} from "~/server/control";
import { db } from "~/server/db";
import { Explained } from "~/server/explained";
import {
  forgetConnection,
  generationOf,
  headscale,
  HeadscaleError,
} from "~/server/headscale";
import { getSetting, setSetting, type Settings } from "~/server/settings";
import { CONFIG, DATABASE, unpackArchive, type Stored } from "./archive";
import { finishCopy } from "./database";
import {
  backupAccess,
  fileOf,
  freeName,
  inWorkFolder,
  listBackups,
  runningVersion,
  takeBackup,
  type Backup,
} from "./take";

const HOUR = 3600_000;
/** By the clock of the server, when hardly anyone is waiting for Headscale. */
const NIGHT = 3;

/** What config.yaml says. Without it, nobody knows where anything is. */
async function currentValues(): Promise<Values> {
  const { file } = await readState();
  if (!file) throw new Explained((await getI18n()).t("errors.backupNoConfig"));
  return file.values;
}

/** Newest first, and whether each one fits the Headscale that is installed. */
export async function backupState() {
  const { file } = await readState();
  const [access, backups, running, setup] = await Promise.all([
    file && backupAccess(file.values),
    listBackups(),
    runningVersion(),
    getSetting("backup"),
  ]);
  const installed = running ?? (await installedVersion());
  return {
    access,
    canRestart: controller().canRestart,
    installed,
    backups: backups.map((backup) => ({
      ...backup,
      fits: fits(backup, installed),
    })),
    nightly: setup?.nightly ?? false,
    failure: setup?.failure ?? null,
  };
}

/** The program itself knows better than an old line in the log. */
const installedVersion = async () => (await installedVersions()).at(-1) ?? null;

/**
 * A new version converts the database when it starts, and an old one cannot
 * handle it any more. If nobody knows the version, trying does no harm: what
 * does not start is undone.
 */
const fits = ({ headscale }: Backup, installed: string | null) =>
  !installed ||
  !headscale ||
  generationOf(installed) === generationOf(headscale);

async function findBackup(name: string): Promise<Backup> {
  const backup = (await listBackups()).find((b) => b.name === name);
  if (!backup) throw new Explained((await getI18n()).t("errors.backupGone"));
  return backup;
}

export const backUp = (actor: string) =>
  exclusive(async () => {
    const backup = await takeBackup({
      reason: "manual",
      by: actor,
      values: await currentValues(),
    });
    await audit(actor, "backup.create", backup.createdAt);
  });

export async function deleteBackup(name: string, actor: string) {
  const { createdAt } = await findBackup(name);
  await rm(fileOf(name));
  await audit(actor, "backup.delete", createdAt);
}

/** The file itself, and when it was made. */
export async function openBackup(name: string, actor: string) {
  const { createdAt, size } = await findBackup(name);
  await audit(actor, "backup.download", createdAt);
  return { file: fileOf(name), size };
}

/** Takes a file that was made here or on another server. */
export async function receiveBackup(content: Readable, actor: string) {
  const { t } = await getI18n();
  await inWorkFolder(async (place) => {
    const file = join(place, "upload");
    await pipeline(content, createWriteStream(file, { mode: 0o600 }));
    const check = async () => {
      const { about, files } = await unpackInto(file, join(place, "content"));
      const database = files.find((f) => f.name === DATABASE);
      if (database) await finishCopy(database.from);
      return about;
    };
    const { createdAt } = await check().catch((error: Error) => {
      throw new Explained(
        t("errors.backupUnreadable", { reason: error.message }),
      );
    });
    const { size } = await stat(file);
    const known = (b: Backup) => b.createdAt === createdAt && b.size === size;
    if ((await listBackups()).some(known))
      throw new Explained(t("errors.backupKnown"));
    await rename(file, fileOf(await freeName("upload-", createdAt)));
    await audit(actor, "backup.upload", createdAt);
  });
}

async function unpackInto(file: string, folder: string) {
  await mkdir(folder);
  return unpackArchive(file, folder);
}

export type RestoreResult =
  | {
      outcome: "restored";
      /** false: Headscale does not accept the key of this interface. */
      connected: boolean;
    }
  /** Headscale does not run with it, what was there before is back. */
  | { outcome: "rolled_back"; reason: string }
  | { outcome: "failed"; reason: string };

export const restoreBackup = (name: string, actor: string) =>
  exclusive(async (): Promise<RestoreResult> => {
    const { t } = await getI18n();
    const backup = await findBackup(name);
    if (backup.database !== "sqlite")
      throw new Explained(t("errors.backupPostgres"));
    const running = await runningVersion();
    if (!fits(backup, running ?? (await installedVersion())))
      throw new Explained(
        t("errors.backupVersion", { version: backup.headscale }),
      );

    return inWorkFolder(async (place) => {
      const { files: next } = await unpackInto(
        fileOf(name),
        join(place, "next"),
      );
      working("save");
      const saved = await takeBackup({
        reason: "restore",
        by: actor,
        values: await valuesNow(next, backup),
        asIs: true,
      });
      const { files: before } = await unpackInto(
        fileOf(saved.name),
        join(place, "before"),
      );
      const finish = async (result: RestoreResult) => {
        await audit(actor, "backup.restore", backup.createdAt, result.outcome);
        return result;
      };

      const problem = await replaceFiles(
        // The same person may have another number on another server.
        next.map((file) => ({ ...file, ...ownerIn(before, file.path) })),
        place,
        { lenient: !running },
      );
      if (!problem) {
        await setSetting("config.restartPending", false);
        const connected = await reconnect(backup.createdAt);
        return finish({ outcome: "restored", connected });
      }
      const second = await replaceFiles(before, place, { undo: true });
      forgetConnection();
      return finish(
        second
          ? {
              outcome: "failed",
              reason: `${problem}\n\n${t("errors.oldFailsToo", { reason: second })}`,
            }
          : { outcome: "rolled_back", reason: problem },
      );
    });
  });

/** If config.yaml is broken, the one from the backup says where things are. */
async function valuesNow(next: Stored[], { headscale }: Backup) {
  const { file } = await readState();
  if (file && Object.keys(file.values).length) return file.values;
  const config = next.find((f) => f.name === CONFIG);
  return config
    ? readValues(await readFile(config.from, "utf8"), generationOf(headscale))
    : {};
}

function ownerIn(files: Stored[], path: string) {
  const file = files.find((f) => f.path === path);
  return file && { mode: file.mode, uid: file.uid, gid: file.gid };
}

/**
 * Puts these files in place while Headscale is down. A function only says which
 * ones when Headscale has stopped writing. null: it runs again.
 */
export async function replaceFiles(
  files: Stored[] | (() => Promise<Stored[]>),
  place: string,
  { undo = false, lenient = undo }: { undo?: boolean; lenient?: boolean } = {},
): Promise<string | null> {
  const { files: theirs, canStop } = controller();
  const nothing = join(place, "nothing");
  await writeFile(nothing, "");
  let failure: string | null = null;
  const work = async () => {
    const all = typeof files === "function" ? await files() : files;
    for (const { name, path, from, ...owner } of all) {
      const database = name === DATABASE;
      const options = { inUse: database && !canStop };
      // What the old database has not finished must not end up in the new one.
      for (const end of database ? ["-wal", "-journal"] : [])
        if (await theirs.size(path + end))
          await theirs.write(path + end, nothing, owner, options);
      await theirs.write(path, from, owner, options);
    }
  };
  const problem = await restartAndWait({
    lenient,
    undo,
    work: () =>
      work().catch((error: Error) => {
        failure = error.message;
        throw error;
      }),
  });
  return failure ?? problem;
}

/**
 * The database is as it was back then: the key of this interface may be missing,
 * and whoever was locked out since then is allowed in again.
 */
async function reconnect(since: string): Promise<boolean> {
  forgetConnection();
  try {
    let client = await headscale();
    try {
      await client.users();
    } catch (error) {
      if (!(error instanceof HeadscaleError) || error.status !== 401)
        throw error;
      const key = env.HEADSCALE_API_KEY
        ? null
        : await createApiKeyLocally(client.generation);
      if (!key) return false;
      await setSetting("headscale.apiKey", key);
      forgetConnection();
      client = await headscale();
    }
    if (!atLeast(client.generation, "0.30")) return true;
    const blocked = await db.blockedDevice.findMany({
      where: { createdAt: { gt: new Date(since) } },
    });
    const keys = new Set(blocked.map((b) => b.machineKey));
    for (const node of keys.size ? await client.nodes() : [])
      if (node.approved && keys.has(node.machineKey))
        await client.setApproval(node.id, false);
    return true;
  } catch {
    return false;
  }
}

export const setNightly = (nightly: boolean) =>
  // The first one is due in the coming night, not right away.
  setSetting("backup", { nightly, last: new Date().toISOString() });

/** Once a night, if someone wants that. */
export async function nightlyBackup(): Promise<News[]> {
  const setup = await getSetting("backup");
  if (!setup?.nightly) return [];
  const now = new Date();
  const due = new Date(now);
  due.setHours(NIGHT, 0, 0, 0);
  if (due > now) due.setDate(due.getDate() - 1);
  const { failure } = setup;
  if (new Date(setup.last) >= due) return [];
  if (failure && now.getTime() - Date.parse(failure.at) < HOUR) return [];

  const note = async (result: Partial<Settings["backup"]>) => {
    const latest = await getSetting("backup");
    if (latest?.nightly)
      await setSetting("backup", { ...latest, failure: undefined, ...result });
  };
  try {
    await exclusive(async () =>
      takeBackup({
        reason: "nightly",
        by: null,
        values: await currentValues(),
      }),
    );
    await note({ last: now.toISOString() });
    return [];
  } catch (error) {
    const text = (error as Error).message;
    await note({ failure: { at: now.toISOString(), text } });
    // It keeps trying, but saying so once a night is enough.
    if (failure) return [];
    return [
      {
        id: `backup/${due.toISOString()}`,
        kind: "down",
        text: (await getI18n()).t("notify.backupFailed", { reason: text }),
        link: "/settings/backup",
        once: true,
      },
    ];
  }
}
