import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "bun:test";

import { apply, fill, prepare } from "../../server/base-path.mjs";

describe("base path", () => {
  const root = mkdtempSync(join(tmpdir(), "base-path-"));
  afterAll(() => rmSync(root, { recursive: true }));
  const read = (name: string) => readFileSync(join(root, name), "utf8");

  it("writes slashes the way they appear there", () => {
    expect(fill('"/__hsui_base__/_next"', "/a/b")).toBe('"/a/b/_next"');
    expect(fill(String.raw`^\/__hsui_base__(?:\/)`, "/a/b")).toBe(
      String.raw`^\/a\/b(?:\/)`,
    );
    expect(fill(String.raw`"^\\/__hsui_base__"`, "/a/b")).toBe(
      String.raw`"^\\/a\\/b"`,
    );
    expect(fill(String.raw`^\/__hsui_base__\/x`, "")).toBe(String.raw`^\/x`);
  });

  it("can be changed any number of times", () => {
    mkdirSync(join(root, ".next/server"), { recursive: true });
    writeFileSync(join(root, ".next/server/a.js"), 'p="/__hsui_base__/x"');
    writeFileSync(join(root, ".next/server/b.js"), "unbeteiligt");
    expect(prepare(root)).toBe(1);
    expect(read(".next/server/a.js")).toBe('p="/x"');
    apply(root, "/admin");
    expect(read(".next/server/a.js")).toBe('p="/admin/x"');
    apply(root, "/netz/ui");
    expect(read(".next/server/a.js")).toBe('p="/netz/ui/x"');
    apply(root, "");
    expect(read(".next/server/a.js")).toBe('p="/x"');
    expect(read(".next/server/b.js")).toBe("unbeteiligt");
  });
});
