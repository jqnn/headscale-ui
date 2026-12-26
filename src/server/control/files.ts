import "server-only";

import {
  chmod,
  chown,
  copyFile,
  lstat,
  realpath,
  rename,
  rm,
  stat,
} from "node:fs/promises";

import { getI18n } from "~/i18n/server";
import { Explained } from "~/server/explained";

/** Whose file it is and who may use it. */
export type Owner = { mode: number; uid: number; gid: number };

/** The files Headscale works with. Paths are the way Headscale sees them. */
export interface Files {
  /** In bytes. null: there is no such file. */
  size(path: string): Promise<number | null>;
  /** Copies it into a local file. null: there is no such file. */
  read(path: string, to: string): Promise<Owner | null>;
  /**
   * Replaces it with a local file. `inUse`: a running Headscale has it open and
   * must be able to go on with the old one until it restarts.
   */
  write(
    path: string,
    from: string,
    owner: Owner,
    options?: { inUse?: boolean },
  ): Promise<void>;
}

const codeOf = (error: unknown) => (error as NodeJS.ErrnoException).code;

/**
 * Files that this interface can open itself. `locate` says where, or null if
 * they are out of its reach.
 */
export function localFiles(
  locate: (path: string) => Promise<string | null> | string | null,
): Files {
  /** null: there is no such file. */
  async function find(path: string) {
    try {
      const place = await locate(path);
      if (place === null) return null;
      // Whoever replaces a link should replace what it leads to.
      const link = (await lstat(place)).isSymbolicLink();
      const file = link ? await realpath(place) : place;
      return { file, about: await stat(file) };
    } catch (error) {
      if (["ENOENT", "ENOTDIR"].includes(codeOf(error) ?? "")) return null;
      throw await explained(error, path);
    }
  }
  const explained = async (error: unknown, path: string) =>
    ["EACCES", "EPERM", "EROFS"].includes(codeOf(error) ?? "")
      ? new Explained((await getI18n()).t("errors.fileForbidden", { path }))
      : error;

  return {
    size: async (path) => (await find(path))?.about.size ?? null,

    async read(path, to) {
      const found = await find(path);
      if (!found) return null;
      try {
        await copyFile(found.file, to);
      } catch (error) {
        throw await explained(error, path);
      }
      const { mode, uid, gid } = found.about;
      return { mode: mode & 0o7777, uid, gid };
    },

    async write(path, from, { mode, uid, gid }, { inUse = false } = {}) {
      const file = (await find(path))?.file;
      const place = file ?? (await locate(path));
      if (place === null)
        throw new Explained(
          (await getI18n()).t("errors.fileForbidden", { path }),
        );
      // Otherwise into the same file: one that is mounted on its own cannot be
      // replaced.
      const apart = inUse || !file;
      const target = apart ? `${place}.headscale-ui` : place;
      try {
        await copyFile(from, target);
        if (!apart) return;
        await chmod(target, mode);
        const now = await stat(target);
        if (now.uid !== uid || now.gid !== gid) await chown(target, uid, gid);
        await rename(target, place);
      } catch (error) {
        if (apart) await rm(target, { force: true });
        throw await explained(error, path);
      }
    },
  };
}

/** Uses the first of the two for every file that can be found there. */
export function preferring(first: Files, second: Files): Files {
  const having = async (path: string) =>
    (await first.size(path).catch(() => null)) !== null ? first : second;
  return {
    size: async (path) => (await having(path)).size(path),
    read: async (path, to) => (await having(path)).read(path, to),
    write: async (path, ...rest) => {
      const files = await having(path);
      try {
        await files.write(path, ...rest);
      } catch (error) {
        // Often it is only visible there, but may not be changed.
        if (files === second) throw error;
        await second.write(path, ...rest);
      }
    },
  };
}
