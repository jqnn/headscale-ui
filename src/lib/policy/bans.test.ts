import { describe, expect, it } from "bun:test";

import type { HsUser } from "~/lib/headscale-types";
import { node } from "~/test/node";
import {
  bansOf,
  brokenBans,
  setBans,
  withoutTests,
  withTests as addTests,
} from "./bans";
import { parsePolicy, removeAt, updateRule } from "./model";

const user = (id: string, name: string): HsUser => ({
  id,
  name,
  displayName: "",
  email: "",
  providerId: "",
  provider: "local",
  avatar: null,
  created: "2026-01-01T00:00:00Z",
});
const [mira, ruth, theo] = [
  user("1", "mira"),
  user("2", "ruth"),
  user("3", "theo"),
];
const nas = node("nas", { tags: ["tag:nas"], addresses: ["100.64.0.1"] });
const laptop = node("laptop", { owner: mira, addresses: ["100.64.0.2"] });
const handy = node("handy", { owner: ruth, addresses: ["100.64.0.3"] });
const net = { users: [mira, ruth, theo], nodes: [nas, laptop, handy] };

const guests = { src: ["group:gaeste"], dst: ["tag:nas"] };
const base = `{
  // people who visit us
  "groups": {
    "group:gaeste": ["ruth@", "theo@"],
  },
  "tagOwners": { "tag:nas": [] },
  "acls": [
    { "action": "accept", "src": ["mira@"], "dst": ["*:*"] },
  ],
}
`;

describe("the text", () => {
  it("holds the bans as comments that Headscale ignores", () => {
    const text = setBans(base, [guests]);
    expect(text).toContain(
      '{\n  // headscale-ui: never {"src":["group:gaeste"],"dst":["tag:nas"]}\n\n  // people who visit us\n',
    );
    expect(bansOf(text)).toEqual([guests]);
    expect(parsePolicy(text)).toEqual(parsePolicy(base));
  });

  it("gets back to what it was without them", () => {
    const other = { src: ["mira@"], dst: ["ruth@"] };
    const two = setBans(setBans(base, [guests]), [guests, other]);
    expect(bansOf(two)).toEqual([guests, other]);
    expect(setBans(two, [other])).toBe(setBans(base, [other]));
    expect(setBans(two, [])).toBe(base);
    expect(bansOf(setBans("", [guests]))).toEqual([guests]);
    const line = '{"acls": []}';
    expect(parsePolicy(setBans(line, [guests])).policy).toEqual({ acls: [] });
  });

  it("only counts comments, and only complete ones", () => {
    expect(
      bansOf(`{
        // headscale-ui: never {"src":["a@"]}
        // headscale-ui: never everything
        "hosts": {"// headscale-ui: never {\\"src\\":[\\"a@\\"],\\"dst\\":[\\"b@\\"]}": "10.0.0.1"},
      }`),
    ).toEqual([]);
  });

  it("keeps the bans when the first section goes", () => {
    const text = removeAt(setBans(base, [guests]), ["groups"]);
    expect(bansOf(text)).toEqual([guests]);
  });
});

describe("brokenBans", () => {
  const check = (text: string, ...bans: (typeof guests)[]) =>
    brokenBans(parsePolicy(text).policy, bans, net);
  const allow = (src: string, target: string, ports = "443") =>
    updateRule(base, null, { src: [src], dst: [{ target, ports }] });

  it("is content as long as nothing allows it", () => {
    expect(check(base, guests)).toEqual([null]);
    expect(check(allow("group:gaeste", "laptop"), guests)).toEqual([null]);
  });

  it.each([
    ["group:gaeste", "tag:nas", "handy", "nas"],
    ["autogroup:member", "*", "handy", "nas"],
    ["100.64.0.3", "100.64.0.1", "handy", "nas"],
    // Has no device yet, but one that joins later would get in.
    ["theo@", "tag:nas", "theo", "nas"],
  ])("finds %s → %s", (src, dst, from, to) => {
    const [way] = check(allow(src, dst), guests);
    expect([way?.from.name, way?.to, way?.rule]).toEqual([from, to, "acls/1"]);
  });

  it("finds what a network without rules allows", () => {
    expect(check("{}", { src: ["ruth@"], dst: ["tag:nas"] })[0]?.rule).toBe("");
  });

  it("covers a tag that no device has yet, and shared networks", () => {
    const backup = { src: ["mira@"], dst: ["tag:backup"] };
    expect(check(allow("mira@", "tag:backup"), backup)[0]?.to).toBe("backup");
    const office = { src: ["ruth@"], dst: ["10.1.0.0/16"] };
    expect(check(allow("ruth@", "10.1.2.0/24"), office)[0]?.to).toBe(
      "10.1.0.0/16",
    );
    expect(check(allow("ruth@", "10.2.0.0/16"), office)).toEqual([null]);
  });

  it("does not keep people from their own devices", () => {
    const members = { src: ["group:gaeste"], dst: ["autogroup:member"] };
    expect(check(allow("autogroup:member", "autogroup:self"), members)).toEqual(
      [null],
    );
    expect(check(allow("ruth@", "ruth@"), members)).toEqual([null]);
    expect(check(allow("ruth@", "mira@"), members)[0]?.to).toBe("laptop");
  });
});

const withTests = (text: string, network: typeof net) =>
  addTests(text, bansOf(text), network);

describe("withTests", () => {
  const text = setBans(base, [guests]);

  it("lets Headscale check the bans, and can be taken back", () => {
    const next = withTests(text, net);
    expect(parsePolicy(next).policy.tests).toEqual([
      {
        src: "100.64.0.3",
        deny: ["22", "80", "443", "445", "3389", "53"].map(
          (port) => `tag:nas:${port}`,
        ),
      },
    ]);
    expect(withoutTests(next)).toBe(text);
    expect(withTests(next, net)).toBe(next);
  });

  it("tries the ports that the rules mention", () => {
    const more = updateRule(text, null, {
      src: ["mira@"],
      dst: [{ target: "tag:nas", ports: "8000-9000, 22" }],
    });
    const [test] = parsePolicy(withTests(more, net)).policy.tests as {
      deny: string[];
    }[];
    expect(test!.deny).toContain("tag:nas:8000");
  });

  it("leaves tests of people alone", () => {
    const own = `{
  "tests": [
    // Mira needs this
    { "src": "mira@", "accept": ["tag:nas:443"] }, // really
  ],
}`;
    const both = setBans(own, [{ src: ["ruth@"], dst: ["tag:nas"] }]);
    const next = withTests(both, net);
    expect(parsePolicy(next).policy.tests).toHaveLength(2);
    expect(withoutTests(next)).toBe(both);
  });

  it("leaves every other character as it was", () => {
    const ban = '// headscale-ui: never {"src":["ruth@"],"dst":["tag:nas"]}';
    const acls =
      '"acls": [{ "action": "accept", "src": ["mira@"], "dst": ["*:*"] }]';
    for (const text of [
      `{\n  ${ban}\n  ${acls},\n  "autoApprovers": { "exitNode": ["tag:nas"] }\n}\n`,
      `{ ${ban}\n${acls} // the end\n, }`,
      `{\r\n  ${ban}\r\n  ${acls},\r\n}\r\n`,
      `{\n  ${ban}\n  "tests": [],\n  ${acls}\n}`,
      `{\n  ${ban}\n  "tests": [{ "src": "mira@", "accept": ["[fd7a::1]:22"] }, { "src": "ruth@", "deny": ["tag:nas:22"] }],\n  ${acls}\n}`,
    ]) {
      const next = withTests(text, net);
      expect(parsePolicy(next).error).toBeUndefined();
      expect(parsePolicy(next).policy.tests).not.toBeUndefined();
      expect(next).not.toBe(text);
      expect(withoutTests(next)).toBe(text);
    }
  });

  it("finds its tests even if someone has arranged the text anew", () => {
    const arranged = withTests(text, net).replace(/\n {4}(?=\{ \/\*)/, " ");
    expect(parsePolicy(arranged).policy.tests).toHaveLength(1);
    const { policy, error } = parsePolicy(withoutTests(arranged));
    expect(error).toBeUndefined();
    expect(policy).toEqual(parsePolicy(text).policy);
  });

  it("only mentions what exists, because Headscale refuses the rest", () => {
    for (const ban of [
      { src: ["theo@"], dst: ["tag:nas"] },
      { src: ["ruth@"], dst: ["tag:gone", "theo@", "nowhere"] },
      { src: ["ruth@"], dst: ["ruth@"] },
    ])
      expect(withTests(setBans(base, [ban]), net)).toBe(setBans(base, [ban]));
  });

  it("names people by the addresses of their devices, networks by one", () => {
    const next = withTests(
      setBans(base, [{ src: ["ruth@"], dst: ["mira@", "10.1.0.0/16"] }]),
      net,
    );
    const [test] = parsePolicy(next).policy.tests as { deny: string[] }[];
    expect(test!.deny).toContain("100.64.0.2:22");
    expect(test!.deny).toContain("10.1.0.1:22");
  });
});
