import { describe, expect, it } from "bun:test";

import { comparePolicies } from "./changes";
import { endingsOf, setEnding } from "./endings";
import { moveAt, parsePolicy, removeEnded, updateRule } from "./model";

const [SOON, LATE] = ["2027-01-01T00:00:00.000Z", "2027-06-01T00:00:00.000Z"];
const rule = { src: ["a@"], dst: [{ target: "tag:nas", ports: "443" }] };
const lines = `{
  "acls": [
    // for the plumber
    {
      "action": "accept",
      "src": ["a@"], // Mira
      "dst": ["tag:nas:443"],
    },
  ],
}`;
const oneLine =
  '{"acls": [{"action": "accept", "src": ["a@"], "dst": ["b@:1"]}]}';

describe("setEnding", () => {
  it("writes a line of its own if the rule has several", () => {
    const next = setEnding(lines, ["acls", 0], SOON);
    expect(next).toContain(
      `    {\n      // headscale-ui: until ${SOON}\n      "action"`,
    );
    expect(parsePolicy(next)).toEqual(parsePolicy(lines));
    expect(endingsOf(next)).toEqual(new Map([["acls/0", SOON]]));
  });

  it("does not swallow the rest of a rule on a single line", () => {
    const next = setEnding(oneLine, ["acls", 0], SOON);
    expect(parsePolicy(next)).toEqual(parsePolicy(oneLine));
    expect(endingsOf(next).get("acls/0")).toBe(SOON);
  });

  it.each([lines, oneLine])("leaves nothing behind when removed", (text) => {
    const next = setEnding(text, ["acls", 0], SOON);
    const later = setEnding(next, ["acls", 0], LATE);
    expect(endingsOf(later).get("acls/0")).toBe(LATE);
    expect(setEnding(later, ["acls", 0], undefined)).toBe(text);
  });
});

describe("endingsOf", () => {
  it("only takes what this interface has written into the rule itself", () => {
    const text = `{
      // headscale-ui: until ${SOON}
      "acls": [
        // headscale-ui: until ${SOON}
        {"src": ["a@", /* headscale-ui: until ${SOON} */ "b@"], "dst": []},
        {"src": ["// headscale-ui: until ${SOON}"], "dst": []},
        { // until ${SOON}
          "src": [], "dst": []},
        { // headscale-ui: until someday
          "src": [], "dst": []},
      ],
    }`;
    expect(parsePolicy(text).error).toBeUndefined();
    expect(endingsOf(text).size).toBe(0);
  });

  it("finds it wherever it is inside the rule", () => {
    const text = `{"ssh": [{}, {"src": [] /* headscale-ui: until ${SOON} */, "dst": []}],
      "grants": [{"src": [], // headscale-ui: until ${LATE}
      }]}`;
    expect(endingsOf(text)).toEqual(
      new Map([
        ["grants/0", LATE],
        ["ssh/1", SOON],
      ]),
    );
  });
});

describe("rules with an ending", () => {
  const text = updateRule("", null, { ...rule, until: SOON });

  it("keep it when they are moved, and other comments when changed", () => {
    const two = updateRule(text, null, { ...rule, src: ["b@"] });
    const moved = moveAt(two, ["acls"], 0, 1);
    expect(endingsOf(moved)).toEqual(new Map([["acls/1", SOON]]));

    const changed = updateRule(setEnding(lines, ["acls", 0], SOON), "acls/0", {
      ...rule,
      dst: [{ target: "tag:nas", ports: "22" }],
      proto: "tcp",
      until: LATE,
    });
    expect(changed).toContain("// Mira");
    expect(changed).toContain("// for the plumber");
    expect(endingsOf(changed).get("acls/0")).toBe(LATE);
    expect(parsePolicy(changed).policy.acls).toEqual([
      { action: "accept", src: ["a@"], dst: ["tag:nas:22"], proto: "tcp" },
    ]);
  });

  it("have it in every grant that one rule turns into", () => {
    const next = updateRule(text, "acls/0", {
      src: ["a@"],
      dst: [
        { target: "10.0.0.0/8", ports: "22" },
        { target: "10.1.0.0/16", ports: "80" },
      ],
      via: ["tag:router"],
      until: LATE,
    });
    expect(endingsOf(next)).toEqual(
      new Map([
        ["grants/0", LATE],
        ["grants/1", LATE],
      ]),
    );
  });

  it("count as changed when only the time is different", () => {
    const later = updateRule(text, "acls/0", { ...rule, until: LATE });
    expect(comparePolicies(text, later).rules).toEqual({
      added: 0,
      removed: 0,
      changed: 1,
    });
  });
});

describe("removeEnded", () => {
  it("takes out what is over and nothing else", () => {
    const text = `{"acls": [
      {"src": ["a@"], /* headscale-ui: until ${SOON} */ "dst": ["x@:*"]},
      {"src": ["b@"], "dst": ["x@:*"]},
      {"src": ["c@"], /* headscale-ui: until ${LATE} */ "dst": ["x@:*"]},
      {"src": ["d@"], /* headscale-ui: until ${SOON} */ "dst": ["x@:*"]}
    ]}`;
    const { text: next, ended } = removeEnded(text, Date.parse(SOON));
    expect(ended).toEqual(["acls/0", "acls/3"]);
    expect(parsePolicy(next).policy.acls!.map((r) => r.src)).toEqual([
      ["b@"],
      ["c@"],
    ]);
    expect(endingsOf(next)).toEqual(new Map([["acls/1", LATE]]));
    expect(removeEnded(next, Date.parse(SOON)).ended).toEqual([]);
  });

  it("never opens the network by removing the last rule", () => {
    const only = updateRule("", null, { ...rule, until: SOON });
    const { text } = removeEnded(only, Date.parse(LATE));
    // Without the list, Headscale would allow everything.
    expect(parsePolicy(text).policy).toEqual({ acls: [] });
  });
});
