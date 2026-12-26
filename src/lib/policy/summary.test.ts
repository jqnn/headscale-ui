import { describe, expect, it } from "bun:test";

import { de } from "~/test/setup";
import type { HsNode } from "~/lib/headscale-types";
import { portsText, visitorsOf, visitorsText } from "./describe";
import { compareReach } from "./evaluate";
import { isUsed, renameSelector, usesOf, type Policy } from "./model";
import { summarize } from "./summary";

const person = (id: string, name: string) => ({ id, name, displayName: "" });
const node = (
  id: string,
  name: string,
  owner: string | null,
  tags: string[] = [],
): HsNode => ({
  id,
  name,
  hostname: name,
  nodeKey: "nodekey:1",
  machineKey: "mkey:1",
  addresses: [`100.64.0.${id}`],
  online: true,
  lastSeen: null,
  created: "2026-01-01T00:00:00Z",
  expiry: null,
  expired: false,
  owner: owner ? person(owner === "mira" ? "1" : "2", owner) : null,
  tags,
  advertisedRoutes: [],
  enabledRoutes: [],
  registerMethod: "",
  os: null,
  clientVersion: null,
  updateAvailable: false,
  ephemeral: null,
  approved: true,
});
const nodes = [
  node("1", "laptop", "mira"),
  node("2", "telefon", "mira"),
  node("3", "pc", "theo"),
  node("4", "nas", null, ["tag:server"]),
];
const user = (id: string, name: string) => ({
  ...person(id, name),
  email: "",
  provider: "local" as const,
  providerId: "",
  avatar: null,
  created: "",
});
const net = { nodes, users: [user("1", "mira"), user("2", "theo")] };

describe("summary", () => {
  it("groups by person", () => {
    const after = {
      acls: [
        { action: "accept", src: ["mira@"], dst: ["mira@:*", "tag:server:*"] },
      ],
    };
    const { lines } = summarize(compareReach({}, after, net), nodes, de);
    const texts = lines.map((l) => l.text);
    expect(texts).toContain("Alle Geräte von mira erreichen pc nicht mehr");
    expect(texts).toContain("pc erreicht nas nicht mehr");
    expect(texts).toContain("nas erreicht alle Geräte von mira nicht mehr");
    expect(texts).toHaveLength(5);

    const short = summarize(compareReach({}, after, net), nodes, de, 2);
    expect(short).toEqual({ lines: lines.slice(0, 2), more: 3 });
  });

  it("names services and the direction", () => {
    const before = { acls: [{ src: ["theo@"], dst: ["tag:server:*"] }] };
    const after = { acls: [{ src: ["theo@"], dst: ["tag:server:22"] }] };
    expect(
      summarize(compareReach(before, after, net), nodes, de).lines,
    ).toEqual([{ text: "pc erreicht nas nur noch über SSH", gained: false }]);
    expect(
      summarize(compareReach(after, before, net), nodes, de).lines,
    ).toEqual([
      { text: "pc erreicht nas jetzt über alle Dienste", gained: true },
    ]);
  });
});

describe("words", () => {
  it("recognizes known services", () => {
    expect(portsText("22,80,443,8080", de)).toBe(
      "SSH, Webseiten und Port 8080",
    );
    expect(portsText("80", de)).toBe("Port 80");
    expect(portsText("*", de)).toBe("alle Dienste");
    expect(portsText(["*/icmp"], de)).toBe("alles über ICMP");
  });

  it("says who reaches a device", () => {
    const policy = {
      acls: [
        { src: ["mira@"], dst: ["tag:server:*"] },
        { src: ["theo@"], dst: ["tag:server:443,80"] },
      ],
    };
    expect(visitorsText(visitorsOf(policy, net, "4", de), de)).toBe(
      "mira: alle Dienste. theo: Webseiten.",
    );
    expect(visitorsText(visitorsOf({ acls: [] }, net, "4", de), de)).toMatch(
      /Niemand/,
    );
  });
});

describe("references", () => {
  it("renames people only as a whole entry", () => {
    expect(
      renameSelector(
        '["mira@", "samira@", "mira@:22", "mira@x.de"]',
        "mira@",
        "m$1@",
      ),
    ).toBe('["m$1@", "samira@", "m$1@:22", "mira@x.de"]');
  });

  it("finds used groups and tags", () => {
    const policy = {
      groups: { "group:a": ["mira@"], "group:b": ["theo@"] },
      tagOwners: { "tag:x": ["group:b"], "tag:y": [] },
      acls: [{ src: ["*"], dst: ["tag:y:*"] }],
    };
    expect(isUsed(policy, "group:a")).toBe(false);
    expect(isUsed(policy, "group:b")).toBe(true);
    expect(isUsed(policy, "tag:x")).toBe(false);
    expect(isUsed(policy, "tag:y")).toBe(true);
  });

  it("says where a group or tag is used", () => {
    const policy = {
      groups: { "group:a": ["mira@"], "group:ab": ["theo@"] },
      tagOwners: { "tag:x": ["group:a"], "tag:y": ["tag:x"] },
      acls: [
        { src: ["mira@"], dst: ["*:*"] },
        { src: ["group:a"], dst: ["tag:x:22"] },
      ],
      grants: [{ src: ["*"], dst: ["*"], ip: ["*"], via: ["tag:x"] }],
      ssh: [{ src: ["group:a"], dst: ["tag:x"], users: ["root"] }],
      autoApprovers: {
        routes: { "10.0.0.0/8": ["group:a"], "10.1.0.0/16": ["tag:y"] },
        exitNode: ["tag:x"],
      },
      nodeAttrs: [{ target: ["tag:x"], attr: ["funnel"] }],
    };
    expect(usesOf(policy, "group:a")).toEqual([
      { kind: "rule", id: "acls/1" },
      { kind: "ssh", index: 0 },
      { kind: "route", key: "10.0.0.0/8" },
      { kind: "tag", key: "tag:x" },
    ]);
    expect(usesOf(policy, "tag:x")).toEqual([
      { kind: "rule", id: "acls/1" },
      { kind: "rule", id: "grants/0" },
      { kind: "ssh", index: 0 },
      { kind: "exit" },
      { kind: "text", key: "nodeAttrs" },
      { kind: "tag", key: "tag:y" },
    ]);
    expect(usesOf(policy, "group:ab")).toEqual([]);
    const bans = [
      { src: ["group:b"], dst: ["*"] },
      { src: ["group:ab"], dst: ["tag:x"] },
    ];
    expect(usesOf(policy, "group:ab", bans)).toEqual([
      { kind: "ban", index: 1 },
    ]);
  });

  it("finds uses in sections of an unexpected shape", () => {
    const policy = {
      acls: { src: ["tag:x"] },
      autoApprovers: ["tag:x"],
    } as unknown as Policy;
    expect(usesOf(policy, "tag:x")).toEqual([
      { kind: "text", key: "acls" },
      { kind: "text", key: "autoApprovers" },
    ]);
  });
});
