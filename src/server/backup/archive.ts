import "server-only";

import { createReadStream, createWriteStream } from "node:fs";
import { isAbsolute, join } from "node:path";
import { pipeline } from "node:stream/promises";
import { createGunzip, createGzip } from "node:zlib";
import { pack } from "tar-stream";
import { z } from "zod";

import { addFile, entriesOf, saveEntry } from "~/server/tar";

const REASONS = [
  "manual",
  "nightly",
  /** Before config.yaml is converted for a newer version. */
  "upgrade",
  /** Before another backup replaces everything. */
  "restore",
  /** Before the address of a device is changed. */
  "address",
] as const;
export type Reason = (typeof REASONS)[number];

const id = z.number().int().min(0);
const stored = z.object({
  /** In the archive. */
  name: z.string(),
  /** The way Headscale sees it. */
  path: z.string().refine(isAbsolute),
  mode: id.max(0o7777),
  uid: id,
  gid: id,
});
const manifest = z.object({
  format: z.literal(1),
  createdAt: z.string().datetime(),
  reason: z.enum(REASONS),
  /** null: this interface on its own. */
  by: z.string().nullable(),
  /** Version of Headscale that last used the database. */
  headscale: z.string(),
  ui: z.string(),
  database: z.enum(["sqlite", "postgres"]),
  files: z.array(stored),
  /** config.yaml refers to these, but they could not be found. */
  missing: z.array(z.string()),
});
export type Manifest = z.infer<typeof manifest>;
/** With the place where the content can be found on this machine. */
export type Stored = z.infer<typeof stored> & { from: string };

export const CONFIG = "headscale/config.yaml";
export const DATABASE = "headscale/db.sqlite";

const MANIFEST = "manifest.json";

/** One file for everything. What it contains comes first, for the list. */
export async function writeArchive(
  to: string,
  about: Manifest,
  files: { name: string; from: string }[],
) {
  const archive = pack();
  const fill = async () => {
    archive.entry({ name: MANIFEST }, JSON.stringify(about, null, 2) + "\n");
    for (const { from, name } of files) {
      const { mode, uid, gid } = about.files.find((f) => f.name === name) ?? {
        mode: 0o600,
      };
      await addFile(archive, { name, mode, uid, gid }, from);
    }
    archive.finalize();
  };
  await Promise.all([
    pipeline(archive, createGzip(), createWriteStream(to, { mode: 0o600 })),
    fill(),
  ]);
}

/** Throws if the file is damaged or something else entirely. */
export async function unpackArchive(file: string, folder?: string) {
  const unzipped = createGunzip();
  // If this fails, whoever reads from it gets the error.
  pipeline(createReadStream(file), unzipped).catch(() => undefined);
  let about: Manifest | undefined;
  const files: Stored[] = [];
  for await (const entry of entriesOf(unzipped)) {
    if (!about) {
      if (entry.header.name !== MANIFEST) break;
      const chunks: Buffer[] = [];
      for await (const chunk of entry) chunks.push(chunk as Buffer);
      about = manifest.parse(JSON.parse(Buffer.concat(chunks).toString()));
      if (!folder) return { about, files };
      continue;
    }
    const known = about.files.find((f) => f.name === entry.header.name);
    if (known) {
      const from = join(folder!, String(files.length));
      await saveEntry(entry, from);
      files.push({ ...known, from });
    } else entry.resume();
  }
  if (files.length !== about?.files.length)
    throw new Error("not a complete backup");
  return { about, files };
}

/** Only what the file says about itself. */
export const readManifest = async (file: string) =>
  (await unpackArchive(file)).about;
