import { describe, expect, it } from "bun:test";

import {
  defineTags,
  listRules,
  parsePolicy,
  removeAt,
  setAt,
  splitDst,
  updateRule,
} from "./model";

const text = `{
  // Familie
  "groups": {
    "group:familie": ["mira@", "theo@"],
  },
  "acls": [
    // Server
    {"action": "accept", "src": ["group:familie"], "dst": ["tag:server:22,443", "drucker:*"]},
  ],
  "grants": [
    {"src": ["mira@"], "dst": ["tag:server"], "ip": ["*"], "via": ["tag:router"]},
  ],
}`;

describe("parsePolicy", () => {
  it("meldet Zeile und Spalte bei Tippfehlern", () => {
    const { error } = parsePolicy('{\n  "acls": [\n    {"src" ["x"]}\n  ]\n}');
    expect(error).toMatchObject({ line: 3 });
  });
  it("lehnt andere Werte als Objekte ab", () => {
    expect(parsePolicy("[]").error).toBeTruthy();
  });
});

describe("splitDst", () => {
  it.each([
    ["tag:server:22,443", "tag:server", "22,443"],
    ["*:*", "*", "*"],
    ["mira@:80", "mira@", "80"],
    ["[fd7a::1]:22", "fd7a::1", "22"],
    ["autogroup:internet:*", "autogroup:internet", "*"],
    ["10.0.0.0/8:1-1024", "10.0.0.0/8", "1-1024"],
  ])("%s", (input, target, ports) => {
    expect(splitDst(input)).toEqual({ target, ports });
  });
});

describe("listRules", () => {
  it("fasst acls und grants zusammen und erkennt, was nur im Text geht", () => {
    const rules = listRules(parsePolicy(text).policy);
    expect(rules).toHaveLength(2);
    expect(rules[0]).toMatchObject({
      id: "acls/0",
      src: ["group:familie"],
      dst: [
        { target: "tag:server", ports: "22,443" },
        { target: "drucker", ports: "*" },
      ],
      simple: true,
    });
    expect(rules[1]).toMatchObject({ id: "grants/0", simple: false });
  });
});

describe("Änderungen am Text", () => {
  it("lassen Kommentare stehen", () => {
    const next = setAt(text, ["groups", "group:gaeste"], ["ruth@"]);
    expect(next).toContain("// Familie");
    expect(next).toContain("// Server");
    expect(parsePolicy(next).policy.groups).toEqual({
      "group:familie": ["mira@", "theo@"],
      "group:gaeste": ["ruth@"],
    });
  });

  it("legen fehlende Abschnitte in leerem Text an", () => {
    const next = updateRule("", null, {
      src: ["mira@"],
      dst: [{ target: "fd7a::1", ports: "22" }],
    });
    expect(parsePolicy(next).policy.acls).toEqual([
      { action: "accept", src: ["mira@"], dst: ["[fd7a::1]:22"] },
    ]);
  });

  it("ändern eine Regel an Ort und Stelle und behalten fremde Felder", () => {
    const withProto =
      '{"acls":[{"action":"accept","proto":"tcp","src":["a@"],"dst":["b@:1"]}]}';
    const next = updateRule(withProto, "acls/0", {
      src: ["c@"],
      dst: [{ target: "b@", ports: "2" }],
    });
    expect(parsePolicy(next).policy.acls).toEqual([
      { action: "accept", proto: "tcp", src: ["c@"], dst: ["b@:2"] },
    ]);
  });

  it("schreiben einfache grants als grants zurück", () => {
    const grants = '{"grants":[{"src":["a@"],"dst":["tag:x"],"ip":["22"]}]}';
    const next = updateRule(grants, "grants/0", {
      src: ["a@"],
      dst: [{ target: "tag:x", ports: "22,443" }],
    });
    expect(parsePolicy(next).policy.grants).toEqual([
      { src: ["a@"], dst: ["tag:x"], ip: ["22", "443"] },
    ]);
  });

  it("entfernen einen Eintrag", () => {
    expect(parsePolicy(removeAt(text, ["acls", 0])).policy.acls).toEqual([]);
  });
});

describe("defineTags", () => {
  const text = `{
  // bleibt stehen
  "ssh": [{ "action": "accept", "src": ["ruth@"], "dst": ["tag:server"], "users": ["root"] }],
  "acls": [{ "action": "accept", "src": ["*"], "dst": ["tag:nas:443"] }],
}`;
  it("ergänzt nur Tags, die Geräte tragen und Regeln nennen", () => {
    const next = defineTags(text, ["tag:server", "tag:nas", "tag:unbenutzt"]);
    expect(parsePolicy(next).policy.tagOwners).toEqual({
      "tag:server": [],
      "tag:nas": [],
    });
    expect(next).toContain("// bleibt stehen");
  });
  it("lässt unbekannte Tags und vorhandene Angaben in Ruhe", () => {
    expect(defineTags(text, [])).toBe(text);
    const owned = `{"tagOwners":{"tag:nas":["ruth@"]},"acls":[{"action":"accept","src":["tag:nas"],"dst":["*:*"]}]}`;
    expect(defineTags(owned, ["tag:nas"])).toBe(owned);
  });
});
