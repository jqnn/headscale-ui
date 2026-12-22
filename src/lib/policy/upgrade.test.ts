import { describe, expect, it } from "bun:test";

import { de } from "~/test/setup";
import type { Policy } from "./model";
import { rejectedBy30 } from "./upgrade";

const ssh = (action: string, src: string, dst: string): Policy => ({
  ssh: [{ action, src: [src], dst: [dst], users: ["root"] }],
});

// Every case was checked against 0.29.8 (accepts all) and 0.30.0-beta.1.
describe("rejectedBy30", () => {
  const rejected: [string, Policy][] = [
    ["SSH to all people", ssh("accept", "ruth@", "autogroup:member")],
    ["SSH check with a tag", ssh("check", "tag:s", "tag:s")],
    ["SSH check for tagged devices", ssh("check", "autogroup:tagged", "tag:s")],
    ["several ports", { grants: [{ ip: ["tcp:80,443"] }] }],
    ["via to a tag", { grants: [{ via: ["tag:s"], dst: ["tag:s"] }] }],
    ["via to a device", { grants: [{ via: ["tag:s"], dst: ["100.64.0.5"] }] }],
    ["domain in a group", { groups: { "group:f": ["user:*@heim.test"] } }],
    ["domain in a tag", { tagOwners: { "tag:s": ["user:*@heim.test"] } }],
    ["Route", { autoApprovers: { routes: { "10.0.0.1/24": ["tag:s"] } } }],
  ];
  it.each(rejected)("reports: %s", (_, policy) => {
    expect(rejectedBy30(policy, de)).toHaveLength(1);
  });

  const fine: [string, Policy][] = [
    ["empty", {}],
    ["SSH to own devices", ssh("check", "autogroup:member", "autogroup:self")],
    ["SSH with a tag", ssh("accept", "tag:s", "tag:s")],
    ["single ports", { grants: [{ ip: ["tcp:80", "443", "80-90"] }] }],
    [
      "via",
      {
        hosts: { heim: "192.168.178.0/24" },
        grants: [{ via: ["tag:s"], dst: ["heim", "autogroup:internet"] }],
      },
    ],
    ["Route", { autoApprovers: { routes: { "10.0.0.0/24": ["tag:s"] } } }],
  ];
  it.each(fine)("accepts: %s", (_, policy) => {
    expect(rejectedBy30(policy, de)).toEqual([]);
  });
});
