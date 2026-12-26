import { describe, expect, it } from "bun:test";

import type { HsNode, HsUser } from "~/lib/headscale-types";
import {
  compareReach,
  reachFrom,
  reachTo,
  rulesTo,
  targetName,
  type Network,
} from "./evaluate";
import { parsePolicy } from "./model";

const user = (id: string, name: string, email = ""): HsUser => ({
  id,
  name,
  displayName: "",
  email,
  provider: "local",
  providerId: "",
  avatar: null,
  created: "2026-01-01T00:00:00Z",
});
const mira = user("1", "mira", "mira@example.com");
const theo = user("2", "theo");

const node = (
  id: string,
  name: string,
  owner: HsUser | null,
  extra: Partial<HsNode> = {},
): HsNode => ({
  id,
  name,
  hostname: name,
  nodeKey: "nodekey:1",
  machineKey: "mkey:1",
  addresses: [`100.64.0.${id}`, `fd7a:115c:a1e0::${id}`],
  online: true,
  lastSeen: null,
  created: "2026-01-01T00:00:00Z",
  expiry: null,
  expired: false,
  owner,
  tags: [],
  advertisedRoutes: [],
  enabledRoutes: [],
  registerMethod: "authKey",
  os: null,
  clientVersion: null,
  updateAvailable: false,
  ephemeral: false,
  approved: true,
  ...extra,
});

const net: Network = {
  users: [mira, theo],
  nodes: [
    node("1", "laptop", mira),
    node("2", "telefon", mira),
    node("3", "pc-theo", theo),
    node("4", "nas", null, {
      tags: ["tag:server"],
      enabledRoutes: ["192.168.178.0/24"],
    }),
    node("5", "vps", null, {
      tags: ["tag:server"],
      enabledRoutes: ["0.0.0.0/0", "::/0"],
    }),
  ],
};

const reach = (policy: string, from: string) =>
  Object.fromEntries(
    reachFrom(parsePolicy(policy).policy, net, from).map((t) => [
      t.kind === "node"
        ? t.node.name
        : t.kind === "subnet"
          ? t.route
          : "internet",
      t.ports.join(","),
    ]),
  );

describe("reachFrom", () => {
  it("allows everything without rules", () => {
    const all = {
      telefon: "*",
      "pc-theo": "*",
      nas: "*",
      vps: "*",
      "192.168.178.0/24": "*",
      internet: "*",
    };
    expect(reach("", "1")).toEqual(all);
    expect(reach("{}", "1")).toEqual(all);
    expect(reach('{"groups":{}}', "1")).toEqual(all);
  });

  it("blocks everything with an empty list of rules", () => {
    expect(reach('{"acls":[]}', "1")).toEqual({});
  });

  it("resolves people by name and email", () => {
    const p = (src: string) =>
      `{"acls":[{"action":"accept","src":["${src}"],"dst":["tag:server:22,443"]}]}`;
    expect(reach(p("mira@"), "1")).toEqual({ nas: "22,443", vps: "22,443" });
    expect(reach(p("mira@example.com"), "1")).toEqual({
      nas: "22,443",
      vps: "22,443",
    });
    expect(reach(p("mira@"), "3")).toEqual({});
    expect(reach(p("mira"), "1")).toEqual({});
  });

  it("resolves groups and allows comments and trailing commas", () => {
    expect(
      reach(
        `{
          // Familie
          "groups": {"group:familie": ["theo@", "mira@"],},
          "acls": [{"action":"accept","src":["group:familie"],"dst":["mira@:80"]}],
        }`,
        "3",
      ),
    ).toEqual({ laptop: "80", telefon: "80" });
  });

  it("limits autogroup:self to own devices", () => {
    const p =
      '{"acls":[{"action":"accept","src":["autogroup:member"],"dst":["autogroup:self:*"]}]}';
    expect(reach(p, "1")).toEqual({ telefon: "*" });
    expect(reach(p, "3")).toEqual({});
    expect(reach(p, "4")).toEqual({});
  });

  it("shows subnets through host names and address ranges", () => {
    expect(
      reach(
        '{"hosts":{"drucker":"192.168.178.40"},"acls":[{"action":"accept","src":["*"],"dst":["drucker:9100"]}]}',
        "1",
      ),
    ).toEqual({ "192.168.178.0/24": "9100" });
    expect(
      reach(
        '{"acls":[{"action":"accept","src":["*"],"dst":["192.168.0.0/16:*"]}]}',
        "1",
      ),
    ).toEqual({ "192.168.178.0/24": "*" });
  });

  it("allows the internet only through autogroup:internet", () => {
    expect(
      reach(
        '{"acls":[{"action":"accept","src":["theo@"],"dst":["autogroup:internet:*"]}]}',
        "3",
      ),
    ).toEqual({ internet: "*" });
  });

  it("understands single addresses, including IPv6", () => {
    expect(
      reach(
        '{"acls":[{"action":"accept","src":["100.64.0.1"],"dst":["100.64.0.3:22"]}]}',
        "1",
      ),
    ).toEqual({ "pc-theo": "22" });
    expect(
      reach(
        '{"acls":[{"action":"accept","src":["*"],"dst":["[fd7a:115c:a1e0::3]:22"]}]}',
        "1",
      ),
    ).toEqual({ "pc-theo": "22" });
  });

  it("evaluates grants and combines ports of several rules", () => {
    expect(
      reach(
        `{"grants":[
          {"src":["mira@"],"dst":["tag:server"],"ip":["tcp:443"]},
          {"src":["mira@"],"dst":["tag:server"],"ip":["22","tcp:443"]},
          {"src":["theo@"],"dst":["tag:server"],"app":{"example.com/cap/x":[]}}
        ]}`,
        "1",
      ),
    ).toEqual({ nas: "443/tcp,22", vps: "443/tcp,22" });
    expect(
      reach('{"grants":[{"src":["*"],"dst":["tag:server"],"app":{}}]}', "1"),
    ).toEqual({});
  });

  it("respects the protocol and a prescribed way", () => {
    const via = (tag: string) =>
      `{"grants":[{"src":["mira@"],"dst":["192.168.178.0/24","autogroup:internet"],"ip":["*"],"via":["${tag}"]}]}`;
    expect(reach(via("tag:server"), "1")).toEqual({
      "192.168.178.0/24": "*",
      internet: "*",
    });
    expect(reach(via("tag:router"), "1")).toEqual({});
    expect(
      reach(
        '{"acls":[{"action":"accept","proto":"udp","src":["mira@"],"dst":["tag:server:*"]}]}',
        "1",
      ),
    ).toEqual({ nas: "*/udp", vps: "*/udp" });
  });

  it("names the rule that allows access", () => {
    const p =
      '{"acls":[{"action":"accept","src":["theo@"],"dst":["*:*"]},{"action":"accept","src":["mira@"],"dst":["tag:server:22"]}]}';
    expect(reachFrom(parsePolicy(p).policy, net, "1")[0]?.rules).toEqual([
      "acls/1",
    ]);
  });

  it("names the rules that let others in, as seen from both sides", () => {
    const { policy } = parsePolicy(
      `{"acls":[
        {"src":["theo@"],"dst":["tag:server:22"]},
        {"src":["*"],"dst":["autogroup:self:*"]},
        {"src":["tag:router"],"dst":["*:*"]},
        {"src":["mira@"],"dst":["pc-theo:22"]}
      ],"grants":[{"src":["mira@"],"dst":["100.64.0.4"],"ip":["443"]}],
      "hosts":{"pc-theo":"100.64.0.3"}}`,
    );
    const names = (id: string) => [...rulesTo(policy, net, id)].sort();
    expect(names("4")).toEqual(["acls/0", "grants/0"]);
    // Only the own second device may use "self", and Theo has just one.
    expect(names("1")).toEqual(["acls/1"]);
    expect(names("3")).toEqual(["acls/3"]);
    expect(names("missing")).toEqual([]);
    for (const { id } of net.nodes) {
      const seen = net.nodes.flatMap((from) =>
        reachFrom(policy, net, from.id).flatMap((t) =>
          t.kind === "node" && t.node.id === id ? t.rules : [],
        ),
      );
      expect(names(id)).toEqual([...new Set(seen)].sort());
    }
  });
});

describe("compareReach", () => {
  it("names gained and lost access", () => {
    const before = parsePolicy(
      '{"acls":[{"action":"accept","src":["theo@"],"dst":["tag:server:*"]}]}',
    ).policy;
    const after = parsePolicy(
      '{"acls":[{"action":"accept","src":["theo@"],"dst":["tag:server:443"]},{"action":"accept","src":["mira@"],"dst":["theo@:22"]}]}',
    ).policy;
    const diff = compareReach(before, after, net);
    expect(
      diff.map(
        (d) =>
          `${d.from.map((n) => n.name).join()}>${d.to.join()}:${d.before}=>${d.after}`,
      ),
    ).toEqual(["laptop,telefon>pc-theo:=>22", "pc-theo>nas,vps:*=>443"]);
  });

  it("agrees with looking at every device on its own", () => {
    const policies = [
      "{}",
      '{"acls":[]}',
      '{"acls":[{"src":["*"],"dst":["autogroup:self:22","192.168.178.40:80"]}]}',
      '{"acls":[{"src":["mira@"],"dst":["mira@:80","100.64.0.0/10:22"]},{"src":["mira@"],"dst":["autogroup:self:*"]}]}',
      '{"grants":[{"src":["*"],"dst":["autogroup:internet","tag:server"],"ip":["tcp:443","22"]}]}',
    ].map((text) => parsePolicy(text).policy);
    for (const before of policies)
      for (const after of policies) {
        const pairs = compareReach(before, after, net).flatMap((c) =>
          c.from.flatMap((from) =>
            c.to
              .filter((to) => to !== from.name)
              .map((to) => `${from.name}>${to}:${c.before}=>${c.after}`),
          ),
        );
        const single = net.nodes.flatMap((from) => {
          const [a, b] = [before, after].map(
            (p) =>
              new Map(
                reachFrom(p, net, from.id).map((t) => [
                  targetName(t),
                  [...t.ports].sort().join(", "),
                ]),
              ),
          ) as [Map<string, string>, Map<string, string>];
          return [...new Set([...a.keys(), ...b.keys()])]
            .filter((to) => a.get(to) !== b.get(to))
            .map(
              (to) =>
                `${from.name}>${to}:${a.get(to) ?? ""}=>${b.get(to) ?? ""}`,
            );
        });
        expect(pairs.sort()).toEqual(single.sort());
      }
  });
});

describe("Large networks", () => {
  const users = Array.from({ length: 100 }, (_, i) =>
    user(String(i + 1), `person${i + 1}`),
  );
  const large: Network = {
    users,
    nodes: Array.from({ length: 1000 }, (_, i) =>
      node(String(i + 1), `device${i + 1}`, i % 5 ? users[i % 100]! : null, {
        tags: i % 5 ? [] : ["tag:server"],
        enabledRoutes: i % 50 ? [] : [`10.${i / 50}.0.0/16`],
      }),
    ),
  };
  const policy = {
    groups: { "group:a": users.slice(0, 50).map((u) => `${u.name}@`) },
    acls: [
      { action: "accept", src: ["group:a"], dst: ["tag:server:22,443"] },
      { action: "accept", src: ["*"], dst: ["autogroup:self:*"] },
      { action: "accept", src: ["tag:server"], dst: ["10.0.0.0/8:443"] },
    ],
  };

  it("stay responsive while editing", () => {
    // Runs in the browser on every input. Between "everything" and "nothing"
    // lie a million pairs of devices, which must never be listed one by one.
    const changes = compareReach({}, { acls: [] }, large);
    const pairs = changes.reduce((n, c) => n + c.from.length * c.to.length, 0);
    expect(pairs).toBeGreaterThanOrEqual(1000 * 999);
    expect(changes.length).toBeLessThan(20_000);
  });

  it("give the same result in both directions", () => {
    for (const id of ["1", "2", "51", "700"]) {
      const to = reachTo(policy, large, id);
      for (const from of large.nodes.slice(0, 60)) {
        const hit = reachFrom(policy, large, from.id).find(
          (t) => t.kind === "node" && t.node.id === id,
        );
        expect(to.get(from.id)).toEqual(hit?.ports);
      }
    }
  });
});
