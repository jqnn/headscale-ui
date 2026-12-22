import type { HsNode, HsUser } from "~/lib/headscale-types";
import {
  contains,
  isExitRoute,
  overlaps,
  parsePrefix,
  type Prefix,
} from "~/lib/ip";
import { splitDst, strings, type Policy } from "./model";

export type Network = { users: HsUser[]; nodes: HsNode[] };

export type Target = { ports: string[]; rules: string[] } & (
  | { kind: "node"; node: HsNode }
  | { kind: "subnet"; route: string; via: HsNode[] }
  | { kind: "internet"; via: HsNode[] }
);

/** What an entry such as "group:familie" or "10.0.0.0/8" covers. */
type Match = { nodes: Set<string>; prefixes: Prefix[] };

function matchesUser(reference: string, user: HsUser): boolean {
  if (reference.endsWith("@")) return user.name === reference.slice(0, -1);
  return (
    (user.email !== "" && user.email === reference) ||
    (user.providerId !== "" && user.providerId === reference)
  );
}

function resolve(
  selector: string,
  policy: Policy,
  net: Network,
  depth = 0,
): Match {
  const none: Match = { nodes: new Set(), prefixes: [] };
  const pick = (test: (n: HsNode) => boolean): Match => ({
    nodes: new Set(net.nodes.filter(test).map((n) => n.id)),
    prefixes: [],
  });
  if (depth > 3) return none;

  if (selector === "*" || selector === "autogroup:danger-all")
    return {
      nodes: new Set(net.nodes.map((n) => n.id)),
      prefixes: ["0.0.0.0/0", "::/0"].map((p) => parsePrefix(p)!),
    };
  if (selector === "autogroup:member") return pick((n) => n.owner !== null);
  if (selector === "autogroup:tagged") return pick((n) => n.tags.length > 0);
  if (selector.startsWith("autogroup:")) return none;
  if (selector.startsWith("tag:"))
    return pick((n) => n.tags.includes(selector));
  if (selector.startsWith("group:")) {
    const members = strings(policy.groups?.[selector]);
    return merge(members.map((m) => resolve(m, policy, net, depth + 1)));
  }
  if (selector.includes("@")) {
    const ids = new Set(
      net.users.filter((u) => matchesUser(selector, u)).map((u) => u.id),
    );
    return pick((n) => n.owner !== null && ids.has(n.owner.id));
  }

  const alias = policy.hosts?.[selector];
  const prefix = parsePrefix(typeof alias === "string" ? alias : selector);
  if (!prefix) return none;
  return {
    nodes: new Set(
      net.nodes
        .filter((n) =>
          n.addresses.some((a) => {
            const address = parsePrefix(a);
            return address !== null && contains(prefix, address);
          }),
        )
        .map((n) => n.id),
    ),
    prefixes: [prefix],
  };
}

function merge(matches: Match[]): Match {
  return {
    nodes: new Set(matches.flatMap((m) => [...m.nodes])),
    prefixes: matches.flatMap((m) => m.prefixes),
  };
}

/** "tcp:443" from grants becomes "443/tcp". */
const portLabel = (entry: string) => {
  const [proto, port] = entry.includes(":") ? entry.split(":") : [null, entry];
  return proto ? `${port}/${proto}` : (port ?? "*");
};

/**
 * Everything `fromId` may reach according to the rules. Whether a device is
 * currently online does not matter.
 */
export function reachFrom(
  policy: Policy,
  net: Network,
  fromId: string,
): Target[] {
  const from = net.nodes.find((n) => n.id === fromId);
  if (!from) return [];

  const targets = new Map<string, Target>();
  const add = (
    key: string,
    make: () => Target,
    ports: string[],
    rule: string,
  ) => {
    const target = targets.get(key) ?? make();
    for (const port of ports)
      if (!target.ports.includes(port)) target.ports.push(port);
    if (target.ports.includes("*")) target.ports = ["*"];
    if (rule && !target.rules.includes(rule)) target.rules.push(rule);
    targets.set(key, target);
  };

  const routes = new Map<string, HsNode[]>();
  // What a device shares itself, it reaches anyway, even without a rule.
  const others = net.nodes.filter((n) => n.id !== from.id);
  for (const node of others)
    for (const route of node.enabledRoutes)
      routes.set(route, [...(routes.get(route) ?? []), node]);
  for (const route of from.enabledRoutes) routes.delete(route);
  const exitNodes = others.filter((n) => n.enabledRoutes.some(isExitRoute));

  const allow = (selector: string, ports: string[], rule: string) => {
    if (selector === "autogroup:self") {
      if (from.owner)
        for (const node of net.nodes)
          if (node.owner?.id === from.owner.id && node.id !== from.id)
            add(
              `node/${node.id}`,
              () => ({ kind: "node", node, ports: [], rules: [] }),
              ports,
              rule,
            );
      return;
    }
    const internet = () => {
      if (exitNodes.length)
        add(
          "internet",
          () => ({ kind: "internet", via: exitNodes, ports: [], rules: [] }),
          ports,
          rule,
        );
    };
    if (selector === "autogroup:internet") return internet();

    const match = resolve(selector, policy, net);
    for (const node of net.nodes)
      if (match.nodes.has(node.id) && node.id !== from.id)
        add(
          `node/${node.id}`,
          () => ({ kind: "node", node, ports: [], rules: [] }),
          ports,
          rule,
        );
    for (const [route, via] of routes) {
      if (isExitRoute(route)) continue;
      const prefix = parsePrefix(route);
      if (prefix && match.prefixes.some((p) => overlaps(p, prefix)))
        add(
          `subnet/${route}`,
          () => ({ kind: "subnet", route, via, ports: [], rules: [] }),
          ports,
          rule,
        );
    }
    if (match.prefixes.some((p) => p.length === 0)) internet();
  };

  if (policy.acls === undefined && policy.grants === undefined) {
    allow("*", ["*"], "");
    return [...targets.values()];
  }

  const isSource = (src: unknown) =>
    strings(src).some((s) => resolve(s, policy, net).nodes.has(from.id));

  (Array.isArray(policy.acls) ? policy.acls : []).forEach((rule, i) => {
    if (rule?.action && rule.action !== "accept") return;
    if (!isSource(rule?.src)) return;
    for (const dst of strings(rule.dst)) {
      const { target, ports } = splitDst(dst);
      const list = ports.split(",").map((p) => p.trim());
      allow(
        target,
        rule.proto && ports !== "*"
          ? list.map((p) => `${p}/${rule.proto}`)
          : list,
        `acls/${i}`,
      );
    }
  });
  (Array.isArray(policy.grants) ? policy.grants : []).forEach((rule, i) => {
    const ip = strings(rule?.ip);
    if (!ip.length || !isSource(rule.src)) return;
    for (const dst of strings(rule.dst))
      allow(dst, ip.map(portLabel), `grants/${i}`);
  });

  return [...targets.values()];
}

export const targetName = (t: Target) =>
  t.kind === "node" ? t.node.name : t.kind === "subnet" ? t.route : "Internet";

export type ReachChange = {
  from: HsNode;
  to: string;
  /** Ports, empty = no access */
  before: string;
  after: string;
};

/** What changes for the devices when `after` applies instead of `before`. */
export function compareReach(
  before: Policy,
  after: Policy,
  net: Network,
): ReachChange[] {
  return net.nodes.flatMap((from) => {
    const index = (policy: Policy) =>
      new Map(
        reachFrom(policy, net, from.id).map((t) => [
          targetName(t),
          [...t.ports].sort().join(", "),
        ]),
      );
    const [old, now] = [index(before), index(after)];
    return [...new Set([...old.keys(), ...now.keys()])]
      .filter((to) => old.get(to) !== now.get(to))
      .map((to) => ({
        from,
        to,
        before: old.get(to) ?? "",
        after: now.get(to) ?? "",
      }));
  });
}
