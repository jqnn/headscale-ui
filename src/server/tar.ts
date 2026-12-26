import "server-only";

import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { open, stat } from "node:fs/promises";
import type { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { extract, type Extract, type Header, type Pack } from "tar-stream";

type Entry = Extract extends AsyncIterable<infer E> ? E : never;

/** Goes through the files of an archive in their order. */
export async function* entriesOf(archive: Readable) {
  const unpacked = extract();
  // Whatever goes wrong here also ends the loop below, with the same error.
  pipeline(archive, unpacked).catch(() => undefined);
  for await (const entry of unpacked) yield entry;
}

/** Writes one of these files to disk and returns the hash of its content. */
export async function saveEntry(entry: Entry, to: string): Promise<string> {
  const hash = createHash("sha256");
  const file = await open(to, "w", 0o600);
  try {
    for await (const chunk of entry as AsyncIterable<Buffer>) {
      hash.update(chunk);
      await file.appendFile(chunk);
    }
  } finally {
    await file.close();
  }
  return hash.digest("hex");
}

export async function addFile(
  archive: Pack,
  header: Partial<Header> & Pick<Header, "name">,
  from: string,
) {
  const { size } = await stat(from);
  await pipeline(
    createReadStream(from),
    archive.entry({ mtime: new Date(), ...header, size }),
  );
}

export async function hashOf(path: string): Promise<string> {
  const hash = createHash("sha256");
  await pipeline(createReadStream(path), hash);
  return hash.digest("hex");
}
