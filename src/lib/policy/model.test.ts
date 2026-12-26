import { describe, expect, it } from "bun:test";

import {
  defineTags,
  listRules,
  moveAt,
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
  it("reports line and column for typos", () => {
    const { error } = parsePolicy('{\n  "acls": [\n    {"src" ["x"]}\n  ]\n}');
    expect(error).toMatchObject({ line: 3 });
  });
  it("rejects values other than objects", () => {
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
  it("combines acls and grants and recognizes what only works in the text", () => {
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
    expect(rules[1]).toMatchObject({
      id: "grants/0",
      via: ["tag:router"],
      simple: true,
    });
    const special = parsePolicy(
      `{"grants":[
        {"src":["a@"],"dst":["tag:x"],"ip":["tcp:22","udp:53"]},
        {"src":["a@"],"dst":["tag:x"],"ip":["*"],"srcPosture":["posture:x"]},
        {"src":["a@"],"dst":["tag:x"],"app":{"example.com/cap/x":[]}},
        {"src":["a@"],"dst":["tag:x"],"ip":["tcp:22","tcp:443"]}
      ]}`,
    ).policy;
    expect(listRules(special).map((r) => r.simple)).toEqual([
      false,
      false,
      false,
      true,
    ]);
    expect(listRules(special)[3]).toMatchObject({
      proto: "tcp",
      dst: [{ target: "tag:x", ports: "22,443" }],
    });
  });
});

describe("changes to the text", () => {
  it("keep comments in place", () => {
    const next = setAt(text, ["groups", "group:gaeste"], ["ruth@"]);
    expect(next).toContain("// Familie");
    expect(next).toContain("// Server");
    expect(parsePolicy(next).policy.groups).toEqual({
      "group:familie": ["mira@", "theo@"],
      "group:gaeste": ["ruth@"],
    });
  });

  it("create missing sections in empty text", () => {
    const next = updateRule("", null, {
      src: ["mira@"],
      dst: [{ target: "fd7a::1", ports: "22" }],
    });
    expect(parsePolicy(next).policy.acls).toEqual([
      { action: "accept", src: ["mira@"], dst: ["[fd7a::1]:22"] },
    ]);
  });

  it("change a rule in place and keep unknown fields", () => {
    const withProto =
      '{"acls":[{"action":"accept","proto":"tcp","src":["a@"],"dst":["b@:1"]}]}';
    const next = updateRule(withProto, "acls/0", {
      src: ["c@"],
      dst: [{ target: "b@", ports: "2" }],
      proto: "tcp",
    });
    expect(parsePolicy(next).policy.acls).toEqual([
      { action: "accept", proto: "tcp", src: ["c@"], dst: ["b@:2"] },
    ]);
  });

  it("write simple grants back as grants", () => {
    const grants = '{"grants":[{"src":["a@"],"dst":["tag:x"],"ip":["22"]}]}';
    const next = updateRule(grants, "grants/0", {
      src: ["a@"],
      dst: [{ target: "tag:x", ports: "22,443" }],
    });
    expect(parsePolicy(next).policy.grants).toEqual([
      { src: ["a@"], dst: ["tag:x"], ip: ["22", "443"] },
    ]);
  });

  it("set and remove the protocol", () => {
    const rule = { src: ["a@"], dst: [{ target: "b@", ports: "53" }] };
    const udp = updateRule("", null, { ...rule, proto: "udp" });
    expect(parsePolicy(udp).policy.acls).toEqual([
      { action: "accept", proto: "udp", src: ["a@"], dst: ["b@:53"] },
    ]);
    expect(parsePolicy(updateRule(udp, "acls/0", rule)).policy.acls).toEqual([
      { action: "accept", src: ["a@"], dst: ["b@:53"] },
    ]);
  });

  it("turn a rule with a prescribed way into a grant", () => {
    const acls =
      '{"acls":[{"action":"accept","src":["a@"],"dst":["10.0.0.0/8:*"]},{"action":"accept","src":["b@"],"dst":["*:*"]}]}';
    const next = updateRule(acls, "acls/0", {
      src: ["a@"],
      dst: [
        { target: "10.0.0.0/8", ports: "22" },
        { target: "autogroup:internet", ports: "*" },
      ],
      proto: "tcp",
      via: ["tag:router"],
    });
    expect(parsePolicy(next).policy).toEqual({
      acls: [{ action: "accept", src: ["b@"], dst: ["*:*"] }],
      grants: [
        {
          src: ["a@"],
          dst: ["10.0.0.0/8"],
          ip: ["tcp:22"],
          via: ["tag:router"],
        },
        {
          src: ["a@"],
          dst: ["autogroup:internet"],
          ip: ["tcp:*"],
          via: ["tag:router"],
        },
      ],
    });
    // Without a way it stays a grant, just without via.
    const back = updateRule(next, "grants/0", {
      src: ["a@"],
      dst: [{ target: "10.0.0.0/8", ports: "22" }],
    });
    expect(parsePolicy(back).policy.grants?.[0]).toEqual({
      src: ["a@"],
      dst: ["10.0.0.0/8"],
      ip: ["22"],
    });
  });

  it("remove an entry", () => {
    expect(parsePolicy(removeAt(text, ["acls", 0])).policy.acls).toEqual([]);
  });

  it("leave valid text behind when removing", () => {
    const list = '{"acls": [\n  {"a": 1}, // eins\n  {"b": 2}, // zwei\n],}';
    expect(removeAt(list, ["acls", 1])).toBe(
      '{"acls": [\n  {"a": 1}, // eins\n],}',
    );
    expect(removeAt(list, ["acls", 0])).toBe(
      '{"acls": [\n  {"b": 2}, // zwei\n],}',
    );
    expect(removeAt('{"groups": {"group:x": ["a@"],},}', ["groups"])).toBe(
      "{}",
    );
    expect(removeAt('{"a": [1,]}', ["a", 0])).toBe('{"a": []}');
    expect(removeAt('{"a": 1}', ["b"])).toBe('{"a": 1}');
  });

  it("cleanly remove the last entry of a single-line list", () => {
    const line = '{"acls": [{"src": ["a@"]}, {"src": ["b@"]}]}';
    expect(removeAt(line, ["acls", 1])).toBe('{"acls": [{"src": ["a@"]}]}');
    const names = '{\n  "groups": { "group:x": ["a@", "b@", "c@"] },\n}';
    expect(removeAt(names, ["groups", "group:x", 2])).toBe(
      '{\n  "groups": { "group:x": ["a@", "b@"] },\n}',
    );
  });
});

describe("removeAt", () => {
  const list = `{
  "acls": [
    // === People ===

    // one
    {"a": 1}, // eins
    // two
    {"b": 2}, // zwei
    // end
  ],
}`;
  it("takes only the comments of the entry itself along", () => {
    expect(removeAt(list, ["acls", 0])).toBe(`{
  "acls": [
    // === People ===

    // two
    {"b": 2}, // zwei
    // end
  ],
}`);
    expect(removeAt(list, ["acls", 1])).toBe(`{
  "acls": [
    // === People ===

    // one
    {"a": 1}, // eins
    // end
  ],
}`);
    expect(removeAt(removeAt(list, ["acls", 1]), ["acls", 0])).toBe(`{
  "acls": [
    // === People ===
    // end
  ],
}`);
  });

  it("does the same in an object", () => {
    const groups = `{
  "groups": {
    // the children
    "group:a": ["a@"], // both
    // the guests
    "group:b": ["b@"],
  },
}`;
    expect(removeAt(groups, ["groups", "group:a"])).toBe(`{
  "groups": {
    // the guests
    "group:b": ["b@"],
  },
}`);
  });

  it("leaves the others alone, whatever is between them", () => {
    const gaps = ["", " ", "\n  ", "\r\n", "\n\n", " // x\n", " /* y,\n z */ "];
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const gap = () => gaps[random(gaps.length)]! + gaps[random(gaps.length)]!;
    for (let round = 0; round < 3000; round++) {
      const values = Array.from({ length: 1 + random(4) }, (_, i) => i);
      const body = values.map((v) => `${gap()}${v}${gap()}`).join(",");
      const source = `{"a": [${body}${random(2) ? `,${gap()}` : ""}]}`;
      const index = random(values.length);
      expect(parsePolicy(removeAt(source, ["a", index]))).toEqual({
        policy: { a: values.filter((v) => v !== index) },
      });
    }
  });
});

describe("moveAt", () => {
  it("takes the comments of an entry along", () => {
    const list = `{
  "acls": [ // all rules
    // one
    {"a": 1}, // eins

    /* two */
    {"b": 2},
    {"c": 3} // drei
    // end
  ],
}`;
    expect(moveAt(list, ["acls"], 0, 2)).toBe(`{
  "acls": [ // all rules
    /* two */
    {"b": 2},

    {"c": 3}, // drei
    // one
    {"a": 1} // eins
    // end
  ],
}`);
  });

  it("keeps single-line lists on one line", () => {
    expect(moveAt('{"a": [1, 2, 3]}', ["a"], 2, 0)).toBe('{"a": [3, 1, 2]}');
    expect(moveAt('{"a": [ 1, /* x */ 2, ]}', ["a"], 1, 0)).toBe(
      '{"a": [ /* x */ 2, 1, ]}',
    );
  });

  it("does not let a line comment swallow the next entry", () => {
    const next = moveAt('{"a": [1, 2, // zwei\n 3]}', ["a"], 1, 0);
    expect(next).toBe('{"a": [2, // zwei\n 1,\n 3]}');
    expect(moveAt('{"a": [\n1, // eins\n2]}', ["a"], 0, 1)).toBe(
      '{"a": [\n2,\n1 // eins\n]}',
    );
  });

  it("changes nothing without a valid place", () => {
    for (const [from, to] of [
      [0, 0],
      [0, 1],
      [-1, 0],
      [3, 0],
    ] as const)
      expect(moveAt('{"a": [1]}', ["a"], from, to)).toBe('{"a": [1]}');
    expect(moveAt("", ["a"], 0, 1)).toBe("");
    expect(moveAt('{"a": {"b": 1, "c": 2}}', ["a"], 0, 1)).toBe(
      '{"a": {"b": 1, "c": 2}}',
    );
  });

  it("only changes the order, whatever is between the entries", () => {
    const gaps = ["", " ", "\n  ", "\r\n", " // a, [b]\n", " /* c,\n\n d */ "];
    // Always the same sequence, so that a failure can be repeated.
    let seed = 1;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const gap = () => gaps[random(gaps.length)]! + gaps[random(gaps.length)]!;
    const comments = (source: string) =>
      (source.match(/\/\/ a, \[b\]|\/\* c,\n\n d \*\//g) ?? []).sort();
    for (let round = 0; round < 3000; round++) {
      const values = Array.from({ length: 2 + random(4) }, (_, i) => `// ${i}`);
      const body = values.map((v) => gap() + JSON.stringify(v) + gap());
      const source = `{"a": [${body.join(",")}${random(2) ? `,${gap()}` : ""}]}`;
      const [from, to] = [random(values.length), random(values.length)];
      const expected = [...values];
      expected.splice(to, 0, ...expected.splice(from, 1));
      const next = moveAt(source, ["a"], from, to);
      expect(parsePolicy(next)).toEqual({ policy: { a: expected } });
      expect(comments(next)).toEqual(comments(source));
    }
  });
});

describe("defineTags", () => {
  const text = `{
  // bleibt stehen
  "ssh": [{ "action": "accept", "src": ["ruth@"], "dst": ["tag:server"], "users": ["root"] }],
  "acls": [{ "action": "accept", "src": ["*"], "dst": ["tag:nas:443"] }],
}`;
  it("only adds tags that devices carry and rules mention", () => {
    const next = defineTags(text, ["tag:server", "tag:nas", "tag:unbenutzt"]);
    expect(parsePolicy(next).policy.tagOwners).toEqual({
      "tag:server": [],
      "tag:nas": [],
    });
    expect(next).toContain("// bleibt stehen");
  });
  it("leaves unknown tags and existing definitions alone", () => {
    expect(defineTags(text, [])).toBe(text);
    const owned = `{"tagOwners":{"tag:nas":["ruth@"]},"acls":[{"action":"accept","src":["tag:nas"],"dst":["*:*"]}]}`;
    expect(defineTags(owned, ["tag:nas"])).toBe(owned);
  });
});
