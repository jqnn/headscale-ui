import { join } from "node:path";
import { expect, it } from "bun:test";

import { databasePath } from "../../prisma/path";

it("starts relative database paths in the prisma folder", () => {
  const root = process.cwd();
  expect(databasePath("file:../data/ui.db")).toBe(join(root, "data/ui.db"));
  expect(databasePath("file:./ui.db")).toBe(join(root, "prisma/ui.db"));
});

it("keeps absolute database paths and drops options of the old engine", () => {
  expect(databasePath("file:/data/ui.db")).toBe("/data/ui.db");
  expect(databasePath("file:///data/my ui.db")).toBe("/data/my ui.db");
  expect(databasePath("file:/data/ui.db?connection_limit=1")).toBe(
    "/data/ui.db",
  );
});
