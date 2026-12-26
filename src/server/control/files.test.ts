import {
  mkdtempSync,
  openSync,
  readFileSync,
  readSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "bun:test";

import { localFiles, preferring, type Files } from "./files";

const root = mkdtempSync(join(tmpdir(), "files-"));
const [file, next] = [join(root, "db"), join(root, "next")];
const files = localFiles((path) => join(root, path));
const { uid, gid } = statSync(root);
const owner = { mode: 0o640, uid, gid };

beforeEach(() => {
  rmSync(file, { force: true });
  writeFileSync(file, "old");
  writeFileSync(next, "new one");
});
afterAll(() => rmSync(root, { recursive: true }));

describe("files of Headscale", () => {
  it("say who they belong to", async () => {
    const copy = join(root, "copy");
    const mode = statSync(file).mode & 0o777;
    expect(await files.read("db", copy)).toEqual({ mode, uid, gid });
    expect(readFileSync(copy, "utf8")).toBe("old");
    expect(await files.size("db")).toBe(3);
    expect(await files.read("nothing", copy)).toBeNull();
    expect(await files.size("nothing")).toBeNull();
  });

  it("are changed in place, because they may be mounted on their own", async () => {
    const { ino } = statSync(file);
    await files.write("db", next, owner);
    expect(readFileSync(file, "utf8")).toBe("new one");
    expect(statSync(file).ino).toBe(ino);
  });

  it("stay as they are for whoever has them open", async () => {
    const open = openSync(file, "r");
    await files.write("db", next, owner, { inUse: true });
    const seen = Buffer.alloc(10);
    expect(seen.toString("utf8", 0, readSync(open, seen))).toBe("old");
    expect(readFileSync(file, "utf8")).toBe("new one");
    expect(statSync(file).mode & 0o777).toBe(0o640);
  });

  it("can be created", async () => {
    rmSync(file);
    await files.write("db", next, owner);
    expect(readFileSync(file, "utf8")).toBe("new one");
    expect(statSync(file).mode & 0o777).toBe(0o640);
  });

  it("are found through links, which stay links", async () => {
    symlinkSync(file, join(root, "link"));
    await files.write("link", next, owner, { inUse: true });
    expect(readFileSync(file, "utf8")).toBe("new one");
  });

  it("come from wherever they can be reached", async () => {
    const written: string[] = [];
    const container: Files = {
      size: async (path) => (path === "db" || path === "key" ? 1 : null),
      read: async () => owner,
      write: async (path) => void written.push(path),
    };
    const both = preferring(files, container);
    expect(await both.size("db")).toBe(3);
    expect(await both.size("key")).toBe(1);
    await both.write("db", next, owner);
    await both.write("key", next, owner);
    expect(readFileSync(file, "utf8")).toBe("new one");
    expect(written).toEqual(["key"]);

    // Visible here, but read-only.
    const readOnly = { ...files, write: () => Promise.reject(new Error("no")) };
    await preferring(readOnly, container).write("db", next, owner);
    expect(written).toEqual(["key", "db"]);
  });
});
