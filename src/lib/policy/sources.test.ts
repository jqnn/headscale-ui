import { describe, expect, it } from "bun:test";

import type { HsUser } from "~/lib/headscale-types";
import { parsePolicy, removeAt, setAt } from "./model";
import { followSources, sourcesOf, withSource } from "./sources";

const user = (id: string, name: string): HsUser => ({
  id,
  name,
  displayName: "",
  email: "",
  provider: "local",
  providerId: "",
  avatar: null,
  created: "2026-01-01T00:00:00Z",
});
const [mira, ruth, theo] = [
  user("1", "mira"),
  user("2", "ruth"),
  user("3", "theo"),
] as [HsUser, HsUser, HsUser];
const base = `{
  "groups": {
    // the four of us
    "group:familie": ["ruth@", "theo@"],
    "group:admins": [
      "mira@", // since 2020
    ],
  },
}
`;
const membersOf = (text: string) => parsePolicy(text).policy.groups;

describe("the note", () => {
  it("is inside the list and leaves nothing behind", () => {
    for (const key of ["group:familie", "group:admins"]) {
      const next = withSource(base, key, "/family */ [1]");
      expect(sourcesOf(next)).toEqual(new Map([[key, "/family */ [1]"]]));
      expect(membersOf(next)).toEqual(membersOf(base));
      const other = withSource(next, key, "$& else");
      expect(sourcesOf(other).get(key)).toBe("$& else");
      expect(withSource(other, key, undefined)).toBe(base);
    }
  });

  it("also fits into an empty list", () => {
    const text = withSource('{"groups": {"group:a": []}}', "group:a", "a");
    expect(sourcesOf(text).get("group:a")).toBe("a");
    expect(membersOf(text)).toEqual({ "group:a": [] });
    const next = followSources(text, [{ user: mira, groups: ["a"] }]);
    expect(membersOf(next)).toEqual({ "group:a": ["mira@"] });
    expect(sourcesOf(next).get("group:a")).toBe("a");
  });

  it("stays when the first or the last member goes", () => {
    for (const key of ["group:familie", "group:admins"]) {
      let text = withSource(base, key, "family");
      while (membersOf(text)?.[key]?.length)
        text = removeAt(text, ["groups", key, 0]);
      expect(parsePolicy(text).error).toBeUndefined();
      expect(sourcesOf(text)).toEqual(new Map([[key, "family"]]));
      expect(membersOf(text)?.[key]).toEqual([]);
    }
  });

  it("does not count if nobody can read it", () => {
    const text = `{"groups": {
      "group:a": [/* headscale-ui: members of family */ "mira@"],
      "group:b": [/* headscale-ui: members of "" */],
    }}`;
    expect(sourcesOf(text).size).toBe(0);
  });
});

describe("followSources", () => {
  const linked = withSource(base, "group:familie", "family");

  it("adds and removes whom the provider knows, and nobody else", () => {
    const next = followSources(linked, [
      { user: mira, groups: ["family", "other"] },
      { user: theo, groups: ["other"] },
    ]);
    // Nobody has said anything about Ruth. Admins follow no group.
    expect(membersOf(next)).toEqual({
      "group:familie": ["ruth@", "mira@"],
      "group:admins": ["mira@"],
    });
    expect(next).toContain("// the four of us");
    expect(next).toContain("// since 2020");
    expect(sourcesOf(next)).toEqual(sourcesOf(linked));
  });

  it("changes nothing without a source or when all is right", () => {
    const people = [{ user: mira, groups: ["family"] }];
    expect(followSources(base, people)).toBe(base);
    const right = [
      { user: ruth, groups: ["family"] },
      { user: theo, groups: ["family"] },
    ];
    expect(followSources(linked, right)).toBe(linked);
  });

  it("lets several groups follow the same one", () => {
    const both = withSource(linked, "group:admins", "family");
    const next = followSources(both, [{ user: mira, groups: [] }]);
    expect(membersOf(next)?.["group:admins"]).toEqual([]);
    const again = followSources(setAt(next, ["groups", "group:c"], []), [
      { user: mira, groups: ["family"] },
    ]);
    expect(membersOf(again)).toEqual({
      "group:familie": ["ruth@", "theo@", "mira@"],
      "group:admins": ["mira@"],
      "group:c": [],
    });
  });
});
