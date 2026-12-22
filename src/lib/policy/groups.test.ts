import { describe, expect, it } from "bun:test";

import type { HsUser } from "~/lib/headscale-types";
import { groupsOf, setGroups } from "./groups";
import { parsePolicy } from "./model";

const mira: HsUser = {
  id: "1",
  name: "mira",
  displayName: "Mira",
  email: "mira@example.com",
  provider: "oidc",
  providerId: "https://login.example.com/1",
  avatar: null,
  created: "2026-01-01T00:00:00Z",
};
const text = `{
  // Family
  "groups": {
    "group:familie": ["mira@", "theo@", "mira@example.com"],
    "group:admins": ["theo@"], // vorsichtig
  },
}`;
const groups = (policy: string) => parsePolicy(policy).policy.groups;

describe("groups of a person", () => {
  it("recognizes them in every notation", () => {
    expect(groupsOf(parsePolicy(text).policy, mira)).toEqual(["group:familie"]);
  });
  it("adds and removes, and leaves the rest including comments alone", () => {
    const next = setGroups(text, mira, ["group:admins", "group:neu"]);
    expect(groups(next)).toEqual({
      "group:familie": ["theo@"],
      "group:admins": ["theo@", "mira@example.com"],
      "group:neu": ["mira@example.com"],
    });
    expect(next).toContain("// Family");
    expect(next).toContain("// vorsichtig");
  });
  it("changes nothing if everything is already right", () => {
    expect(setGroups(text, mira, ["group:familie"])).toBe(text);
  });
  it("also creates the first group in empty rules", () => {
    expect(groups(setGroups("", mira, ["group:neu"]))).toEqual({
      "group:neu": ["mira@example.com"],
    });
  });
});
