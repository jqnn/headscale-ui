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

export function matchesUser(reference: string, user: HsUser): boolean {
  if (reference.endsWith("@")) return user.name === reference.slice(0, -1);
  return (
    (user.email !== "" && user.email === reference) ||
    (user.providerId !== "" && user.providerId === reference)
  );
}

type Resolve = (selector: string) => Match;

/** Resolves each entry only once, no matter how many rules contain it. */
function resolver(policy: Policy, net: Network): Resolve {
  const pick = (test: (n: HsNode) => boolean): Match => ({
    nodes: new Set(net.nodes.filter(test).map((n) => n.id)),
    prefixes: [],
  });
  let addresses: { id: string; prefix: Prefix }[] | undefined;
  const parsedAddresses = () =>
    (addresses ??= net.nodes.flatMap((n) =>
      n.addresses.flatMap((a) => {
        const prefix = parsePrefix(a);
        return prefix ? [{ id: n.id, prefix }] : [];
      }),
    ));

  const single = (selector: string): Match => {
    const none: Match = { nodes: new Set(), prefixes: [] };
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
        parsedAddresses()
          .filter((a) => contains(prefix, a.prefix))
          .map((a) => a.id),
      ),
      prefixes: [prefix],
    };
  };

  const known = new Map<string, Match>();
  const resolve = (selector: string, depth = 0): Match => {
    // Groups could contain each other.
    if (depth > 3) return { nodes: new Set(), prefixes: [] };
    const key = `${selector.startsWith("group:") ? depth : 0}/${selector}`;
    let match = known.get(key);
    if (!match) {
      match = selector.startsWith("group:")
        ? merge(
            strings(policy.groups?.[selector]).map((m) =>
              resolve(m, depth + 1),
            ),
          )
        : single(selector);
      known.set(key, match);
    }
    return match;
  };
  return (selector) => resolve(selector);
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

type Rule = {
  id: string;
  from: Set<string>;
  allows: { target: string; ports: string[] }[];
  /** Tags of the devices that must carry the traffic; empty = any. */
  via: string[];
};

/** All rules that allow something, with the devices they apply to. */
function rulesOf(policy: Policy, resolve: Resolve): Rule[] {
  const sources = (src: unknown) => merge(strings(src).map(resolve)).nodes;
  const acls = (Array.isArray(policy.acls) ? policy.acls : []).flatMap(
    (rule, i): Rule[] => {
      if (!rule || (rule.action && rule.action !== "accept")) return [];
      const allows = strings(rule.dst).map((dst) => {
        const { target, ports } = splitDst(dst);
        const list = ports.split(",").map((p) => p.trim());
        return {
          target,
          ports: rule.proto ? list.map((p) => `${p}/${rule.proto}`) : list,
        };
      });
      return [{ id: `acls/${i}`, from: sources(rule.src), allows, via: [] }];
    },
  );
  const grants = (Array.isArray(policy.grants) ? policy.grants : []).flatMap(
    (rule, i): Rule[] => {
      const ports = strings(rule?.ip).map(portLabel);
      if (!rule || !ports.length) return [];
      const allows = strings(rule.dst).map((target) => ({ target, ports }));
      return [
        {
          id: `grants/${i}`,
          from: sources(rule.src),
          allows,
          via: strings(rule.via),
        },
      ];
    },
  );
  return [...acls, ...grants];
}

/** Targets by key. Can include the asking device itself. */
type Reach = Map<string, Target>;
type Reachability = {
  of: (from: HsNode) => Reach;
  /** Devices of the same kind reach the same targets. */
  kindOf: (from: HsNode) => string;
};

const nodeKey = (id: string) => `node/${id}`;

/**
 * Calculates reachability for many devices. Most devices in a network share the
 * same rules, so each kind of device is only calculated once.
 */
function reachability(policy: Policy, net: Network): Reachability {
  const resolve = resolver(policy, net);
  const open = policy.acls === undefined && policy.grants === undefined;
  const rules: Rule[] = open
    ? [
        {
          id: "",
          from: new Set(net.nodes.map((n) => n.id)),
          allows: [{ target: "*", ports: ["*"] }],
          via: [],
        },
      ]
    : rulesOf(policy, resolve);
  const personal = rules.some((r) =>
    r.allows.some((a) => a.target === "autogroup:self"),
  );
  const routes = new Map<string, { prefix: Prefix | null; via: HsNode[] }>();
  for (const node of net.nodes)
    for (const route of node.enabledRoutes) {
      const known = routes.get(route);
      if (known) known.via.push(node);
      else routes.set(route, { prefix: parsePrefix(route), via: [node] });
    }
  const exitNodes = net.nodes.filter((n) => n.enabledRoutes.some(isExitRoute));

  const kindOf = (from: HsNode) =>
    JSON.stringify([
      rules.flatMap((r, i) => (r.from.has(from.id) ? [i] : [])),
      personal ? from.owner?.id : null,
      // A device reaches what it shares itself without a rule.
      from.enabledRoutes.length ? from.id : null,
    ]);

  const calculate = (from: HsNode): Reach => {
    const targets: Reach = new Map();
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
    const addNode = (node: HsNode, ports: string[], rule: string) =>
      add(
        nodeKey(node.id),
        () => ({ kind: "node", node, ports: [], rules: [] }),
        ports,
        rule,
      );
    const exits = exitNodes.filter((n) => n.id !== from.id);
    const own = new Set(from.enabledRoutes);

    const allow = (
      selector: string,
      ports: string[],
      { id: rule, via: way }: Rule,
    ) => {
      /** With a prescribed way only devices with one of these tags count. */
      const carriers = (nodes: HsNode[]) =>
        way.length
          ? nodes.filter((n) => n.tags.some((tag) => way.includes(tag)))
          : nodes;
      if (selector === "autogroup:self") {
        if (from.owner)
          for (const node of net.nodes)
            if (node.owner?.id === from.owner.id) addNode(node, ports, rule);
        return;
      }
      const internet = () => {
        const via = carriers(exits);
        if (via.length)
          add(
            "internet",
            () => ({ kind: "internet", via, ports: [], rules: [] }),
            ports,
            rule,
          );
      };
      if (selector === "autogroup:internet") return internet();

      const match = resolve(selector);
      if (!way.length)
        for (const node of net.nodes)
          if (match.nodes.has(node.id)) addNode(node, ports, rule);
      for (const [route, { prefix, via: all }] of routes) {
        const via = carriers(all);
        if (isExitRoute(route) || own.has(route) || !via.length) continue;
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

    for (const rule of rules)
      if (rule.from.has(from.id))
        for (const { target, ports } of rule.allows) allow(target, ports, rule);
    return targets;
  };

  const known = new Map<string, Reach>();
  return {
    kindOf,
    of: (from) => {
      const kind = kindOf(from);
      let reach = known.get(kind);
      if (!reach) known.set(kind, (reach = calculate(from)));
      return reach;
    },
  };
}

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
  const reach = reachability(policy, net).of(from);
  return [...reach.values()].filter(
    (t) => t.kind !== "node" || t.node.id !== fromId,
  );
}

/** The other direction: who may reach `nodeId`, and on which ports. */
export function reachTo(
  policy: Policy,
  net: Network,
  nodeId: string,
): Map<string, string[]> {
  const { of } = reachability(policy, net);
  return new Map(
    net.nodes.flatMap((from) => {
      const target = of(from).get(nodeKey(nodeId));
      return target && from.id !== nodeId ? [[from.id, target.ports]] : [];
    }),
  );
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
  const [old, now] = [reachability(before, net), reachability(after, net)];
  const index = (reach: Reach) =>
    new Map(
      [...reach.values()].map((t) => [
        targetName(t),
        [...t.ports].sort().join(", "),
      ]),
    );
  const difference = (from: HsNode) => {
    const [a, b] = [index(old.of(from)), index(now.of(from))];
    return [...new Set([...a.keys(), ...b.keys()])]
      .filter((to) => a.get(to) !== b.get(to))
      .map((to) => ({ to, before: a.get(to) ?? "", after: b.get(to) ?? "" }));
  };
  const known = new Map<string, ReturnType<typeof difference>>();
  return net.nodes.flatMap((from) => {
    const kind = `${old.kindOf(from)} ${now.kindOf(from)}`;
    let changes = known.get(kind);
    if (!changes) known.set(kind, (changes = difference(from)));
    return changes
      .filter(({ to }) => to !== from.name)
      .map((change) => ({ from, ...change }));
  });
}
