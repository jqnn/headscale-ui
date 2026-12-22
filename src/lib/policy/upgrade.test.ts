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
    ["SSH auf alle Personen", ssh("accept", "ruth@", "autogroup:member")],
    ["SSH bestätigen mit Tag", ssh("check", "tag:s", "tag:s")],
    ["SSH bestätigen getaggt", ssh("check", "autogroup:tagged", "tag:s")],
    ["mehrere Ports", { grants: [{ ip: ["tcp:80,443"] }] }],
    ["via auf Tag", { grants: [{ via: ["tag:s"], dst: ["tag:s"] }] }],
    ["via auf Gerät", { grants: [{ via: ["tag:s"], dst: ["100.64.0.5"] }] }],
    ["Domain in Gruppe", { groups: { "group:f": ["user:*@heim.test"] } }],
    ["Domain in Tag", { tagOwners: { "tag:s": ["user:*@heim.test"] } }],
    ["Route", { autoApprovers: { routes: { "10.0.0.1/24": ["tag:s"] } } }],
  ];
  it.each(rejected)("meldet: %s", (_, policy) => {
    expect(rejectedBy30(policy, de)).toHaveLength(1);
  });

  const fine: [string, Policy][] = [
    ["leer", {}],
    ["SSH auf eigene", ssh("check", "autogroup:member", "autogroup:self")],
    ["SSH mit Tag", ssh("accept", "tag:s", "tag:s")],
    ["einzelne Ports", { grants: [{ ip: ["tcp:80", "443", "80-90"] }] }],
    [
      "via",
      {
        hosts: { heim: "192.168.178.0/24" },
        grants: [{ via: ["tag:s"], dst: ["heim", "autogroup:internet"] }],
      },
    ],
    ["Route", { autoApprovers: { routes: { "10.0.0.0/24": ["tag:s"] } } }],
  ];
  it.each(fine)("lässt durch: %s", (_, policy) => {
    expect(rejectedBy30(policy, de)).toEqual([]);
  });
});
