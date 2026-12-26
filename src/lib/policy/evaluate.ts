import type { HsNode, HsUser } from "~/lib/headscale-types";
import { contains, isExitRoute, overlaps, parsePrefix } from "~/lib/ip";
import type { Prefix } from "~/lib/ip";
import { splitDst, strings, type Policy } from "./model";

export type Network = { users: HsUser[]; nodes: HsNode[] };

export type Target = { ports: string[]; rules: string[] } & (
  | { kind: "node"; node: HsNode }
  | { kind: "subnet"; route: string; via: HsNode[] }
  | { kind: "internet"; via: HsNode[] }
);

export function matchesUser(reference: string, user: HsUser): boolean {
  if (reference.endsWith("@")) return user.name === reference.slice(0, -1);
  return (
    (user.email !== "" && user.email === reference) ||
    (user.providerId !== "" && user.providerId === reference)
  );
}

/**
 * What an entry such as "group:familie" or "10.0.0.0/8" covers. Devices are
 * given by their position in the network, in ascending order.
 */
type Match = {
  nodes: readonly number[];
  /** Shared networks, without the internet. */
  routes: readonly string[];
  internet: boolean;
};
const NOTHING: Match = { nodes: [], routes: [], internet: false };

/** Devices that no rule can tell apart: same owner and same tags. */
type Cell = { owner: string | null; nodes: number[] };

/** Everything about a network that does not depend on the rules. */
type Index = {
  nodes: HsNode[];
  users: HsUser[];
  position: Map<string, number>;
  cells: Cell[];
  cellOf: number[];
  owned: Map<string, number[]>;
  /** Who shares a network, without the internet. */
  routes: Map<string, HsNode[]>;
  exits: HsNode[];
  match: (selector: string) => Match;
};

function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

function buildIndex({ nodes, users }: Network): Index {
  const all = nodes.map((_, i) => i);
  const position = new Map(nodes.map((n, i) => [n.id, i]));
  const owned = new Map<string, number[]>();
  const tagged = new Map<string, number[]>();
  const routes = new Map<string, HsNode[]>();
  const cells: Cell[] = [];
  const cellOf: number[] = [];
  const known = new Map<string, number>();
  nodes.forEach((node, i) => {
    const owner = node.owner?.id ?? null;
    if (owner !== null) push(owned, owner, i);
    for (const tag of new Set(node.tags)) push(tagged, tag, i);
    for (const route of new Set(node.enabledRoutes))
      if (!isExitRoute(route)) push(routes, route, node);
    const key = JSON.stringify([owner, node.tags]);
    let cell = known.get(key);
    if (cell === undefined) {
      known.set(key, (cell = cells.length));
      cells.push({ owner, nodes: [] });
    }
    cells[cell]!.nodes.push(i);
    cellOf.push(cell);
  });

  const people = new Map<string, string[]>();
  for (const user of users) {
    push(people, `${user.name}@`, user.id);
    // An address never ends in "@", so the two cannot be confused.
    for (const ref of new Set([user.email, user.providerId]))
      if (ref && !ref.endsWith("@")) push(people, ref, user.id);
  }

  let addresses: { at: number; prefix: Prefix }[] | undefined;
  let networks: { route: string; prefix: Prefix }[] | undefined;
  const byAddress = (prefix: Prefix): Match => {
    addresses ??= nodes.flatMap((n, at) =>
      n.addresses.flatMap((a) => {
        const prefix = parsePrefix(a);
        return prefix ? [{ at, prefix }] : [];
      }),
    );
    networks ??= [...routes.keys()].flatMap((route) => {
      const prefix = parsePrefix(route);
      return prefix ? [{ route, prefix }] : [];
    });
    return {
      nodes: ascending(
        addresses.filter((a) => contains(prefix, a.prefix)).map((a) => a.at),
      ),
      routes: networks
        .filter((n) => overlaps(prefix, n.prefix))
        .map((n) => n.route),
      internet: prefix.length === 0,
    };
  };

  const single = (selector: string): Match => {
    const only = (nodes: number[]) => ({ ...NOTHING, nodes });
    if (selector === "*" || selector === "autogroup:danger-all")
      return {
        nodes: all,
        routes: [...routes.keys()].filter((r) => parsePrefix(r)),
        internet: true,
      };
    if (selector === "autogroup:member")
      return only(all.filter((i) => nodes[i]!.owner !== null));
    if (selector === "autogroup:tagged")
      return only(all.filter((i) => nodes[i]!.tags.length > 0));
    if (selector.startsWith("autogroup:")) return NOTHING;
    if (selector.startsWith("tag:")) return only(tagged.get(selector) ?? []);
    if (selector.includes("@")) {
      const ids = people.get(selector) ?? [];
      return only(
        ids.length === 1
          ? (owned.get(ids[0]!) ?? [])
          : ascending(ids.flatMap((id) => owned.get(id) ?? [])),
      );
    }
    const prefix = parsePrefix(selector);
    return prefix ? byAddress(prefix) : NOTHING;
  };

  const found = new Map<string, Match>();
  return {
    nodes,
    users,
    position,
    cells,
    cellOf,
    owned,
    routes,
    exits: nodes.filter((n) => n.enabledRoutes.some(isExitRoute)),
    match: (selector) => {
      let match = found.get(selector);
      if (!match) found.set(selector, (match = single(selector)));
      return match;
    },
  };
}

const ascending = (list: number[]) => [...new Set(list)].sort((a, b) => a - b);

const indexes = new WeakMap<HsNode[], Index>();

/** Several places ask about the same network, often on every input. */
function indexOf(net: Network): Index {
  let index = indexes.get(net.nodes);
  if (index?.users !== net.users)
    indexes.set(net.nodes, (index = buildIndex(net)));
  return index;
}

/** Hosts and groups are defined in the rules, everything else is not. */
function resolver(policy: Policy, index: Index) {
  const known = new Map<string, Match>();
  const resolve = (selector: string, depth = 0): Match => {
    // Groups could contain each other.
    if (depth > 3) return NOTHING;
    if (!selector.startsWith("group:")) {
      const literal =
        selector === "*" ||
        selector.includes("@") ||
        /^(autogroup|tag):/.test(selector);
      const alias = literal ? undefined : policy.hosts?.[selector];
      if (typeof alias !== "string") return index.match(selector);
      return parsePrefix(alias) ? index.match(alias) : NOTHING;
    }
    const key = `${depth}/${selector}`;
    let match = known.get(key);
    if (!match) {
      match = merge(
        strings(policy.groups?.[selector]).map((m) => resolve(m, depth + 1)),
      );
      known.set(key, match);
    }
    return match;
  };
  return (selector: string) => resolve(selector);
}

function merge(matches: Match[]): Match {
  if (matches.length === 1) return matches[0]!;
  return {
    nodes: ascending(matches.flatMap((m) => m.nodes)),
    routes: [...new Set(matches.flatMap((m) => m.routes))],
    internet: matches.some((m) => m.internet),
  };
}

/** "tcp:443" from grants becomes "443/tcp". */
const portLabel = (entry: string) => {
  const [proto, port] = entry.includes(":") ? entry.split(":") : [null, entry];
  return proto ? `${port}/${proto}` : (port ?? "*");
};

/** One destination of a rule. */
type Allow = Match & {
  rule: string;
  ports: string[];
  /** autogroup:self: the devices of whoever is asking. */
  self: boolean;
  /** Tags of the devices that must carry the traffic; empty = any. */
  way: string[];
};
type Rule = { from: readonly number[]; allows: Allow[] };

/** All rules that allow something, with the devices they apply to. */
function rulesOf(policy: Policy, index: Index): Rule[] {
  const resolve = resolver(policy, index);
  const allow = (
    rule: string,
    target: string,
    ports: string[],
    way: string[] = [],
  ): Allow => {
    const self = target === "autogroup:self";
    const match =
      target === "autogroup:internet"
        ? { ...NOTHING, internet: true }
        : resolve(target);
    return {
      ...match,
      // With a prescribed way it is not about the devices themselves.
      nodes: way.length ? [] : match.nodes,
      rule,
      ports,
      self,
      way,
    };
  };
  if (policy.acls === undefined && policy.grants === undefined)
    return [{ from: index.match("*").nodes, allows: [allow("", "*", ["*"])] }];

  const sources = (src: unknown) => merge(strings(src).map(resolve)).nodes;
  const acls = (Array.isArray(policy.acls) ? policy.acls : []).flatMap(
    (rule, i): Rule[] => {
      if (!rule || (rule.action && rule.action !== "accept")) return [];
      const allows = strings(rule.dst).map((dst) => {
        const { target, ports } = splitDst(dst);
        const list = ports.split(",").map((p) => p.trim());
        return allow(
          `acls/${i}`,
          target,
          rule.proto ? list.map((p) => `${p}/${rule.proto}`) : list,
        );
      });
      return [{ from: sources(rule.src), allows }];
    },
  );
  const grants = (Array.isArray(policy.grants) ? policy.grants : []).flatMap(
    (rule, i): Rule[] => {
      const ports = strings(rule?.ip).map(portLabel);
      if (!rule || !ports.length) return [];
      const way = strings(rule.via);
      return [
        {
          from: sources(rule.src),
          allows: strings(rule.dst).map((target) =>
            allow(`grants/${i}`, target, ports, way),
          ),
        },
      ];
    },
  );
  return [...acls, ...grants];
}

/** Devices to which exactly the same rules apply. */
type Kind = {
  allows: Allow[];
  /** Whether anything depends on who owns the asking device. */
  personal: boolean;
  /** Ports of each device by position, without autogroup:self. */
  ports: () => Int32Array;
};
type Reachability = { index: Index; kindOf: (at: number) => Kind };

function buildReachability(policy: Policy, index: Index): Reachability {
  const rules = rulesOf(policy, index);
  const applies: string[] = index.nodes.map(() => "");
  rules.forEach((rule, i) => {
    for (const at of rule.from) applies[at] += `${i},`;
  });
  const kinds = new Map<string, Kind>();
  return {
    index,
    kindOf: (at) => {
      const key = applies[at]!;
      let kind = kinds.get(key);
      if (!kind) {
        const allows = key
          .split(",")
          .slice(0, -1)
          .flatMap((i) => rules[Number(i)]!.allows);
        let ports: Int32Array | undefined;
        kind = {
          allows,
          personal: allows.some((a) => a.self),
          ports: () => (ports ??= portsByNode(allows, index.nodes.length)),
        };
        kinds.set(key, kind);
      }
      return kind;
    },
  };
}

function portsByNode(allows: Allow[], size: number): Int32Array {
  const all = new Int32Array(size);
  for (const { nodes, ports } of allows) {
    // Neighbors usually have the same, so the last answer mostly fits.
    let [from, to] = [-1, -1];
    for (const at of nodes) {
      const now = all[at]!;
      if (now !== from) [from, to] = [now, withPorts(now, ports)];
      all[at] = to;
    }
  }
  return all;
}

/**
 * Every combination of ports gets a number, 0 is "no access". Comparing two
 * devices is then comparing two numbers.
 */
const portSets: { text: string; ports: string[] }[] = [{ text: "", ports: [] }];
const portSetIds = new Map([["", 0]]);

function withPorts(set: number, added: string[]): number {
  const ports = addPorts([...portSets[set]!.ports], added).sort();
  const text = ports.join(", ");
  let id = portSetIds.get(text);
  if (id === undefined) {
    portSetIds.set(text, (id = portSets.length));
    portSets.push({ text, ports });
  }
  return id;
}

/** Changes and returns `ports`. "*" makes all others superfluous. */
function addPorts(ports: string[], added: string[]): string[] {
  for (const port of added) if (!ports.includes(port)) ports.push(port);
  return ports.includes("*") ? ["*"] : ports;
}

const evaluated = new WeakMap<Policy, Reachability>();

/** Kept as long as rules and network stay the same. */
function reachability(policy: Policy, net: Network): Reachability {
  const index = indexOf(net);
  let reach = evaluated.get(policy);
  if (reach?.index !== index)
    evaluated.set(policy, (reach = buildReachability(policy, index)));
  return reach;
}

/** Shared networks and the internet, as seen from one device. */
function placesFrom(allows: Allow[], index: Index, from: HsNode): Target[] {
  const places = new Map<string, Target>();
  const own = new Set(from.enabledRoutes);
  const add = (make: Target, key: string, { ports, rule }: Allow) => {
    const place = places.get(key) ?? make;
    place.ports = addPorts(place.ports, ports);
    if (rule && !place.rules.includes(rule)) place.rules.push(rule);
    places.set(key, place);
  };
  for (const allow of allows) {
    /** With a prescribed way only devices with one of these tags count. */
    const carriers = (nodes: HsNode[]) =>
      allow.way.length
        ? nodes.filter((n) => n.tags.some((tag) => allow.way.includes(tag)))
        : nodes;
    for (const route of allow.routes) {
      // A device reaches what it shares itself without a rule.
      if (own.has(route)) continue;
      const via = carriers(index.routes.get(route)!);
      if (via.length)
        add({ kind: "subnet", route, via, ports: [], rules: [] }, route, allow);
    }
    if (!allow.internet) continue;
    const via = carriers(index.exits).filter((n) => n.id !== from.id);
    if (via.length)
      add({ kind: "internet", via, ports: [], rules: [] }, "internet", allow);
  }
  return [...places.values()];
}

/**
 * Everything `fromId` may reach according to the rules: first the devices, then
 * shared networks and the internet. Whether a device is currently online does
 * not matter.
 */
export function reachFrom(
  policy: Policy,
  net: Network,
  fromId: string,
): Target[] {
  const { index, kindOf } = reachability(policy, net);
  const at = index.position.get(fromId);
  if (at === undefined) return [];
  const from = index.nodes[at]!;
  const { allows } = kindOf(at);
  const targets = new Map<number, Target>();
  for (const { nodes, self, ports, rule } of allows)
    for (const to of self ? ownedBy(index, from) : nodes) {
      if (to === at) continue;
      let target = targets.get(to);
      if (!target) {
        target = { kind: "node", node: index.nodes[to]!, ports: [], rules: [] };
        targets.set(to, target);
      }
      target.ports = addPorts(target.ports, ports);
      if (rule && !target.rules.includes(rule)) target.rules.push(rule);
    }
  return [...targets.values(), ...placesFrom(allows, index, from)];
}

const ownedBy = (index: Index, node: HsNode) =>
  (node.owner && index.owned.get(node.owner.id)) ?? [];

/** The other direction: who may reach `nodeId`, and on which ports. */
export function reachTo(
  policy: Policy,
  net: Network,
  nodeId: string,
): Map<string, string[]> {
  const { index, kindOf } = reachability(policy, net);
  const reached = new Map<string, string[]>();
  const at = index.position.get(nodeId);
  if (at === undefined) return reached;
  const owner = index.nodes[at]!.owner?.id;
  const known = new Map<Allow[], [string[], string[]]>();
  index.nodes.forEach((from, i) => {
    if (i === at) return;
    const { allows } = kindOf(i);
    let ports = known.get(allows);
    if (!ports) {
      const hits = allows.map((a) => (a.self ? null : a.nodes.includes(at)));
      const collect = (own: boolean) =>
        allows.reduce<string[]>(
          (all, a, i) => ((hits[i] ?? own) ? addPorts(all, a.ports) : all),
          [],
        );
      known.set(allows, (ports = [collect(false), collect(true)]));
    }
    const own = owner !== undefined && from.owner?.id === owner;
    const list = ports[own ? 1 : 0];
    if (list.length) reached.set(from.id, list);
  });
  return reached;
}

/** The rules that let anyone reach `nodeId`. */
export function rulesTo(
  policy: Policy,
  net: Network,
  nodeId: string,
): Set<string> {
  const { index, kindOf } = reachability(policy, net);
  const found = new Set<string>();
  const at = index.position.get(nodeId);
  if (at === undefined) return found;
  const owner = index.nodes[at]!.owner?.id;
  /** Whether the devices these rules apply to include one of the owner. */
  const asking = new Map<Allow[], boolean>();
  index.nodes.forEach((from, i) => {
    if (i === at) return;
    const { allows } = kindOf(i);
    const own = owner !== undefined && from.owner?.id === owner;
    asking.set(allows, own || !!asking.get(allows));
  });
  for (const [allows, own] of asking)
    for (const { rule, self, nodes } of allows)
      if (rule && !found.has(rule) && (self ? own : nodes.includes(at)))
        found.add(rule);
  return found;
}

/** Everything that these entries cover: devices and shared networks. */
export function covered(policy: Policy, net: Network, selectors: string[]) {
  const index = indexOf(net);
  const { nodes, routes } = merge(selectors.map(resolver(policy, index)));
  return { nodes: nodes.map((at) => index.nodes[at]!), routes };
}

export type Way = { from: HsNode; to: string; rule: string };

/**
 * Any one way in which something in `src` reaches something in `dst`. The
 * devices of one person do not count as different from each other.
 */
export function findWay(
  policy: Policy,
  net: Network,
  src: string[],
  dst: string[],
): Way | null {
  const { index, kindOf } = reachability(policy, net);
  const to = covered(policy, net, dst);
  const targets = new Set(to.nodes.map((n) => index.position.get(n.id)!));
  const networks = new Set(to.routes);
  // The answer is the same for devices with the same rules and owner.
  const seen = new Map<Kind, Set<string | undefined>>();
  for (const from of covered(policy, net, src).nodes) {
    const kind = kindOf(index.position.get(from.id)!);
    const owner = from.owner?.id;
    const known = seen.get(kind) ?? new Set();
    if (owner !== undefined && known.has(owner)) continue;
    seen.set(kind, known.add(owner));
    for (const { nodes, routes, self, rule } of kind.allows) {
      if (self) continue;
      const at = nodes.find((n) => {
        const node = index.nodes[n]!;
        return (
          targets.has(n) &&
          node !== from &&
          (owner === undefined || node.owner?.id !== owner)
        );
      });
      if (at !== undefined) return { from, to: index.nodes[at]!.name, rule };
      const route = routes.find(
        (r) => networks.has(r) && !from.enabledRoutes.includes(r),
      );
      if (route) return { from, to: route, rule };
    }
  }
  return null;
}

export const targetName = (t: Target) =>
  t.kind === "node" ? t.node.name : t.kind === "subnet" ? t.route : "Internet";

/**
 * The same change for every device in `from` and every target in `to`. Never
 * about a device and itself, even if it is in both lists. The devices in each
 * list share owner and tags.
 */
export type ReachChange = {
  from: HsNode[];
  to: string[];
  /** Ports, empty = no access */
  before: string;
  after: string;
};

/** Same change for several targets of one cell. */
type Step = { cell: number; to: number[]; before: number; after: number };

/**
 * What changes for the devices when `after` applies instead of `before`.
 *
 * Even a small change can affect millions of pairs in a large network. They are
 * therefore never listed one by one, but as blocks of devices that no rule can
 * tell apart.
 */
export function compareReach(
  before: Policy,
  after: Policy,
  net: Network,
): ReachChange[] {
  const [old, now] = [reachability(before, net), reachability(after, net)];
  const { index } = old;
  const { nodes, cells, cellOf } = index;
  const names = (list: number[]) => list.map((i) => nodes[i]!.name);

  /** What changes between two kinds, for the targets in the given cells. */
  const stepsIn = (a: Kind, b: Kind, chosen: Iterable<number>, own = false) => {
    const steps: Step[] = [];
    const [was, is] = [a.ports(), b.ports()];
    const full = ({ allows }: Kind, set: number) =>
      own
        ? allows.reduce((s, x) => (x.self ? withPorts(s, x.ports) : s), set)
        : set;
    for (const cell of chosen) {
      const found = new Map<string, Step>();
      let last: Step | undefined;
      for (const at of cells[cell]!.nodes) {
        const [before, after] = [full(a, was[at]!), full(b, is[at]!)];
        if (before === after) continue;
        if (last?.before !== before || last.after !== after) {
          const key = `${before} ${after}`;
          last = found.get(key) ?? { cell, to: [], before, after };
          found.set(key, last);
        }
        last.to.push(at);
      }
      steps.push(...found.values());
    }
    return steps;
  };
  const everywhere = cells.map((_, i) => i);
  const cellsOf = new Map<string, number[]>();
  cells.forEach(({ owner }, i) => {
    if (owner !== null) push(cellsOf, owner, i);
  });

  const placesText = (allows: Allow[], from: HsNode) =>
    new Map(
      placesFrom(allows, index, from).map((p) => [
        targetName(p),
        [...p.ports].sort().join(", "),
      ]),
    );
  const placeChanges = (a: Kind, b: Kind, from: HsNode) => {
    const [was, is] = [placesText(a.allows, from), placesText(b.allows, from)];
    return [...new Set([...was.keys(), ...is.keys()])].flatMap((to) => {
      const change = { before: was.get(to) ?? "", after: is.get(to) ?? "" };
      return change.before === change.after ? [] : [{ to: [to], ...change }];
    });
  };

  // Devices of the same cell with the same rules before and after.
  const blocks = new Map<Kind, Map<Kind, Map<string, number[]>>>();
  nodes.forEach((node, i) => {
    const [a, b] = [old.kindOf(i), now.kindOf(i)];
    let to = blocks.get(a);
    if (!to) blocks.set(a, (to = new Map<Kind, Map<string, number[]>>()));
    let lists = to.get(b);
    if (!lists) to.set(b, (lists = new Map<string, number[]>()));
    // What a device shares itself, it does not need a rule for.
    push(lists, node.enabledRoutes.length ? `own ${i}` : `${cellOf[i]}`, i);
  });

  const changes: ReachChange[] = [];
  for (const [a, to] of blocks)
    for (const [b, lists] of to) {
      const general = stepsIn(a, b, everywhere);
      const targets = new Map(general.map((s) => [s, names(s.to)]));
      let places: ReturnType<typeof placeChanges> | undefined;
      for (const list of lists.values()) {
        const from = list.map((i) => nodes[i]!);
        const first = from[0]!;
        const cell = cellOf[list[0]!]!;
        const own = a.personal || b.personal ? (first.owner?.id ?? null) : null;
        const add = (step: Step, to: string[]) => {
          const text = {
            before: portSets[step.before]!.text,
            after: portSets[step.after]!.text,
          };
          if (step.cell !== cell) return changes.push({ from, to, ...text });
          // Without the device itself nothing may be left of a block.
          const only = <T>(all: T[], others: number[], except: number[]) =>
            except.length === 1
              ? all.filter((_, i) => others[i] !== except[0])
              : all;
          const rest = {
            from: only(from, list, step.to),
            to: only(to, step.to, list),
          };
          if (rest.from.length && rest.to.length)
            changes.push({ ...rest, ...text });
        };
        for (const [step, to] of targets)
          if (own === null || cells[step.cell]!.owner !== own) add(step, to);
        if (own !== null)
          for (const step of stepsIn(a, b, cellsOf.get(own)!, true))
            add(step, names(step.to));
        const shared = first.enabledRoutes.length
          ? placeChanges(a, b, first)
          : (places ??= placeChanges(a, b, first));
        for (const change of shared) changes.push({ from, ...change });
      }
    }
  return changes;
}
