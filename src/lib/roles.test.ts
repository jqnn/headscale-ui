import { describe, expect, it } from "bun:test";

import { assignable, roleCan, roleFrom, ROLES } from "./roles";

describe("roles", () => {
  it("never pass on more permissions than someone has themselves", () => {
    expect(assignable("owner")).toEqual(ROLES.filter((r) => r !== "owner"));
    expect(assignable("admin")).toContain("admin");
    expect(assignable("it")).toEqual(["it", "auditor", "viewer", "member"]);
    for (const role of ["network", "auditor", "viewer", "member"] as const)
      expect(assignable(role)).toEqual([]);
  });
  it("let only the owner transfer ownership", () => {
    expect(ROLES.filter((r) => roleCan(r, "owner"))).toEqual(["owner"]);
  });
  it("do not let members see anything of others", () => {
    expect(ROLES.filter((r) => !roleCan(r, "read"))).toEqual(["member"]);
  });
});

describe("roleFrom", () => {
  it.each([
    ["admin", "admin"],
    [" Network ", "network"],
    [["alle", "it", "auditor"], "it"],
    ["owner", null],
    [["owner", "member"], "member"],
    ["unbekannt", null],
    [undefined, null],
    [{ role: "admin" }, null],
  ] as const)("%p becomes %p", (claim, expected) => {
    expect(roleFrom(claim)).toBe(expected);
  });
});
