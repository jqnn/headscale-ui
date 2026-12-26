import { describe, expect, it } from "bun:test";

import { de, en } from "~/test/setup";
import { comparePolicies, policyChangeText } from "./changes";

const text = (before: string, after: string, i18n = en) =>
  policyChangeText(JSON.stringify(comparePolicies(before, after)), i18n);

const RULE = `{"action": "accept", "src": ["mira@"], "dst": ["tag:nas:*"]}`;
const OTHER = `{"action": "accept", "src": ["theo@"], "dst": ["tag:nas:22"]}`;

describe("policyChangeText", () => {
  it("counts rules, wherever they are", () => {
    expect(text(`{"acls": []}`, `{"acls": [${RULE}]}`)).toBe("1 rule added");
    expect(text(`{"acls": [${RULE}, ${OTHER}]}`, `{"acls": []}`)).toBe(
      "2 rules removed",
    );
    expect(text(`{"acls": [${RULE}]}`, `{"acls": [${OTHER}]}`)).toBe(
      "1 rule changed",
    );
    expect(
      text(
        `{"acls": [${RULE}]}`,
        `{"acls": [${RULE}], "grants": [{"src": ["*"], "dst": ["*"], "ip": ["*"]}]}`,
      ),
    ).toBe("1 rule added");
    expect(text(`{}`, `{"ssh": [{"action": "accept"}]}`)).toBe(
      "1 SSH rule added",
    );
  });

  it("counts bans, which are comments", () => {
    const ban = `{ // headscale-ui: never {"src":["mira@"],"dst":["tag:nas"]}
}`;
    expect(text(`{}`, ban)).toBe("1 ban added");
    expect(text(ban, `{}`, de)).toBe("1 Verbot entfernt");
  });

  it("counts rules that exist twice", () => {
    expect(text(`{"acls": [${RULE}, ${RULE}]}`, `{"acls": [${RULE}]}`)).toBe(
      "1 rule removed",
    );
  });

  it("names groups, tags and addresses", () => {
    expect(
      text(
        `{"groups": {"group:family": ["mira@"], "group:guests": []}}`,
        `{"groups": {"group:family": ["mira@", "theo@"]}, "tagOwners": {"tag:nas": []}, "hosts": {"printer": "10.0.0.5"}}`,
      ),
    ).toBe(
      "groups family and guests changed, tag nas changed, named address printer changed",
    );
  });

  it("mentions parts it does not know by their name", () => {
    expect(
      text(`{}`, `{"nodeAttrs": [], "autoApprovers": {"exitNode": []}}`),
    ).toBe("nodeAttrs changed, automatic approvals changed");
  });

  it("notices that only the layout has changed", () => {
    expect(
      text(
        `{"acls": [${RULE}, ${OTHER}]}`,
        `{// note\n"acls": [${OTHER}, ${RULE}]}`,
      ),
    ).toBe("only order or comments changed");
  });

  it("does not care about the order of keys", () => {
    expect(
      comparePolicies(
        `{"acls": [{"src": ["a@"], "dst": ["b@:*"]}]}`,
        `{"acls": [{"dst": ["b@:*"], "src": ["a@"]}]}`,
      ).rules,
    ).toBeUndefined();
  });

  it("says why it happened", () => {
    const change = {
      ...comparePolicies(`{"acls": [${RULE}]}`, `{"acls": []}`),
    };
    expect(
      policyChangeText(JSON.stringify({ ...change, why: "restored" }), de),
    ).toBe("früherer Stand zurückgeholt: 1 Regel entfernt");
  });

  it("survives broken text", () => {
    expect(text("", "{")).toBe("only order or comments changed");
  });
});
