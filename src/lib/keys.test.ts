import { expect, it } from "bun:test";

import type { HsAuthKey } from "./headscale-types";
import { filterKeys } from "./keys";

const key = (id: string, over: Partial<HsAuthKey>): HsAuthKey => ({
  id,
  prefix: "",
  description: "",
  user: null,
  tags: [],
  reusable: false,
  ephemeral: false,
  used: false,
  created: null,
  expiry: null,
  state: "valid",
  ...over,
});
const mira = { id: "1", name: "mira", displayName: "" };

it("filters keys by person and kind", () => {
  const keys = [
    key("a", { user: mira }),
    key("b", { user: mira, reusable: true }),
    key("c", { user: mira, tags: ["tag:server"], reusable: true }),
    key("d", { tags: ["tag:server"], ephemeral: true }),
  ];
  const ids = (owner: string | null, kind: string | null = null) =>
    filterKeys(keys, { owner, kind })
      .map((k) => k.id)
      .join("");
  expect(ids(null)).toBe("abcd");
  // With tags, the devices belong to nobody.
  expect(ids("1")).toBe("ab");
  expect(ids("tags")).toBe("cd");
  expect(ids(null, "once")).toBe("ad");
  expect(ids("1", "reusable")).toBe("b");
  expect(ids(null, "ephemeral")).toBe("d");
  expect(ids(null, "gibtesnicht")).toBe("abcd");
});
