import { Database } from "bun:sqlite";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  truncateSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it, mock } from "bun:test";

import { readValues } from "~/lib/config/document";
import { emptyDatabase } from "~/test/database";

const { db, remove } = await emptyDatabase();
const root = mkdtempSync(join(tmpdir(), "backup-"));
const theirs = join(root, "headscale");
const own = join(root, "own");
const config = join(theirs, "config.yaml");
const database = join(theirs, "db.sqlite");

void mock.module("~/env", () => ({
  env: { DATA_DIR: own, HEADSCALE_CONFIG_PATH: config },
}));
void mock.module("~/server/db", () => ({ db }));
const { setSetting } = await import("~/server/settings");
await setSetting("headscale.generation", "0.28");
const { listBackups, takeBackup, fileOf } = await import("./take");
const { finishCopy, writeAddresses } = await import("./database");
const { DATABASE, readManifest, unpackArchive } = await import("./archive");

const TEXT = `
database: { type: sqlite, sqlite: { path: ${database} } }
noise: { private_key_path: ${join(theirs, "noise.key")} }
policy: { mode: file, path: policy.hujson }
dns: { extra_records_path: ${join(theirs, "names.json")} }
`;
const values = readValues(TEXT, "0.29");

let running: Database;
beforeEach(() => {
  running?.close();
  rmSync(theirs, { recursive: true, force: true });
  rmSync(own, { recursive: true, force: true });
  mkdirSync(theirs);
  mkdirSync(own);
  writeFileSync(config, TEXT);
  writeFileSync(join(theirs, "noise.key"), "secret", { mode: 0o600 });
  writeFileSync(join(theirs, "policy.hujson"), "{}", { mode: 0o640 });
  running = new Database(database);
  running.run("PRAGMA journal_mode = WAL");
  running.run("CREATE TABLE nodes (name TEXT)");
  running.run("INSERT INTO nodes VALUES ('laptop')");
});
afterAll(async () => {
  running.close();
  rmSync(root, { recursive: true });
  await remove();
});

const order = { reason: "manual", by: "mira", values } as const;
const place = () => mkdtempSync(join(root, "place-"));
const namesIn = (file: string) => {
  const copy = new Database(file, { readonly: true });
  const names = copy.query("SELECT name FROM nodes").values().flat();
  copy.close();
  return names;
};
const messageOf = (work: Promise<unknown>) =>
  work.then(
    () => "worked",
    (error: Error) => error.message,
  );

describe("a backup", () => {
  it("contains what a running Headscale has not finished writing", async () => {
    // Everything is still in the file next to it.
    expect(statSync(`${database}-wal`).size).toBeGreaterThan(0);
    const { name } = await takeBackup(order);
    const { files } = await unpackArchive(fileOf(name), place());
    const copy = files.find((f) => f.name === DATABASE)!;
    expect(copy.path).toBe(database);
    expect(namesIn(copy.from)).toEqual(["laptop"]);
    // And Headscale goes on undisturbed.
    running.run("INSERT INTO nodes VALUES ('phone')");
    expect(namesIn(database)).toEqual(["laptop", "phone"]);
  });

  it("says what it is, and keeps the rights of every file", async () => {
    const backup = await takeBackup(order);
    expect(backup).toMatchObject({
      reason: "manual",
      by: "mira",
      // This old one does not note its version in the database.
      headscale: "0.28",
      database: "sqlite",
      missing: [join(theirs, "names.json")],
    });
    const { files } = await readManifest(fileOf(backup.name));
    expect(files.map(({ name, mode }) => [name, mode])).toEqual([
      ["headscale/config.yaml", statSync(config).mode & 0o777],
      [DATABASE, statSync(database).mode & 0o777],
      ["headscale/noise.key", 0o600],
      ["headscale/policy.hujson", 0o640],
    ]);
    expect(await listBackups()).toMatchObject([{ name: backup.name }]);
    // Nobody else on the server should be able to read it.
    expect(statSync(fileOf(backup.name)).mode & 0o777).toBe(0o600);
  });

  it("takes the version from the database if it is there", async () => {
    running.run("CREATE TABLE database_versions (version TEXT)");
    running.run("INSERT INTO database_versions VALUES ('v0.29.9')");
    expect((await takeBackup(order)).headscale).toBe("v0.29.9");
  });

  it("shows one moment even while Headscale is writing", async () => {
    let n = 0;
    const timer = setInterval(() => {
      if (n < 40) running.run("INSERT INTO nodes VALUES (?)", [`${n++}`]);
    }, 5);
    const { name } = await takeBackup(order);
    clearInterval(timer);
    const { files } = await unpackArchive(fileOf(name), place());
    const names = namesIn(files.find((f) => f.name === DATABASE)!.from);
    expect(names).toEqual([
      "laptop",
      ...Array.from({ length: names.length - 1 }, (_, i) => `${i}`),
    ]);
  });

  it("leaves nothing behind", async () => {
    const { name } = await takeBackup(order);
    expect(readdirSync(join(own, "backups"))).toEqual([name]);
  });

  it("does not pretend to work if something is missing or broken", async () => {
    rmSync(join(theirs, "noise.key"));
    expect(await messageOf(takeBackup(order))).toContain("noise.key");
    running.close();
    writeFileSync(join(theirs, "noise.key"), "secret");
    truncateSync(database, 100);
    rmSync(`${database}-wal`, { force: true });
    expect(await messageOf(takeBackup(order))).not.toBe("worked");
    expect(await listBackups()).toEqual([]);
  });

  it("also keeps a broken state if it has to come back", async () => {
    running.close();
    writeFileSync(database, "rubbish");
    rmSync(`${database}-wal`, { force: true });
    rmSync(join(theirs, "noise.key"));
    const { name } = await takeBackup({ ...order, asIs: true });
    const { files } = await unpackArchive(fileOf(name), place());
    expect(files.map((f) => f.name)).toEqual([
      "headscale/config.yaml",
      DATABASE,
      "headscale/policy.hujson",
    ]);
    expect(readFileSync(files[1]!.from, "utf8")).toBe("rubbish");
  });

  it("makes room only for its own kind", async () => {
    await takeBackup(order);
    for (let i = 0; i < 9; i++)
      await takeBackup({ ...order, reason: "nightly", by: null });
    const reasons = (await listBackups()).map((b) => b.reason);
    expect(reasons.filter((r) => r === "nightly")).toHaveLength(7);
    expect(reasons.filter((r) => r === "manual")).toHaveLength(1);
  });
});

describe("an archive", () => {
  it("is refused if a part is missing", async () => {
    const { name } = await takeBackup(order);
    const file = fileOf(name);
    truncateSync(file, statSync(file).size - 200);
    expect(await messageOf(unpackArchive(file, place()))).not.toBe("worked");
  });

  it("is refused if it is something else", async () => {
    const file = join(root, "notes.tar.gz");
    writeFileSync(file, "just some notes");
    expect(await messageOf(readManifest(file))).not.toBe("worked");
  });

  it("does not get in the way of the others", async () => {
    const { name } = await takeBackup(order);
    writeFileSync(join(own, "backups", "notes.tar.gz"), "just some notes");
    expect((await listBackups()).map((b) => b.name)).toEqual([name]);
  });
});

describe("a copied database", () => {
  it("fits into one file afterwards", async () => {
    const copy = join(place(), "db");
    for (const end of ["", "-wal"])
      writeFileSync(copy + end, readFileSync(database + end));
    await finishCopy(copy);
    if (existsSync(`${copy}-wal`)) expect(statSync(`${copy}-wal`).size).toBe(0);
    rmSync(`${copy}-wal`, { force: true });
    expect(namesIn(copy)).toEqual(["laptop"]);
  });
});

describe("writeAddresses", () => {
  const { from, to } = { from: "100.64.0.1", to: "100.64.0.77" };
  /** A copy as it is after Headscale has stopped. */
  const copy = () => {
    const file = join(place(), "copy");
    const made = new Database(file);
    made.run("PRAGMA journal_mode = WAL");
    made.run("CREATE TABLE nodes (id INTEGER, ipv4 TEXT, ipv6 TEXT)");
    made.run(`INSERT INTO nodes VALUES
      (1, '100.64.0.1', 'fd7a:115c:a1e0::1'), (2, '100.64.0.2', NULL)`);
    made.close();
    return file;
  };
  const addressesIn = (file: string) => {
    const opened = new Database(file, { readonly: true });
    const rows = opened.query("SELECT * FROM nodes ORDER BY id").values();
    opened.close();
    return rows;
  };

  it("changes only this device, and both of its addresses at once", async () => {
    const file = copy();
    await writeAddresses(file, "1", [
      { from, to },
      { from: "fd7a:115c:a1e0::1", to: "fd7a:115c:a1e0::77" },
    ]);
    // Everything is in the main file, because only that is put back.
    const rest = statSync(`${file}-wal`, { throwIfNoEntry: false });
    expect(rest?.size ?? 0).toBe(0);
    expect(addressesIn(file)).toEqual([
      [1, to, "fd7a:115c:a1e0::77"],
      [2, "100.64.0.2", null],
    ]);
  });
  it("stops if someone has changed something in the meantime", async () => {
    for (const [id, change] of [
      ["1", { from: "100.64.0.9", to }],
      ["1", { from, to: "100.64.0.2" }],
      ["3", { from, to }],
    ] as const) {
      const file = copy();
      const before = addressesIn(file);
      expect(await messageOf(writeAddresses(file, id, [change]))).toContain(
        "inzwischen geändert",
      );
      expect(addressesIn(file)).toEqual(before);
    }
  });
});
