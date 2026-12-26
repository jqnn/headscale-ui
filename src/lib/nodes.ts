import type { I18n } from "~/i18n";
import { daysUntil } from "~/lib/format";
import type { HsNode, HsUserRef } from "~/lib/headscale-types";
import { isExitRoute, parsePrefix } from "~/lib/ip";

export const personName = (user: HsUserRef) =>
  user.displayName || user.name || `#${user.id}`;

/**
 * With manually created people and an identity provider, two "mira" can easily
 * appear. The email address is then added to the name.
 */
export function distinguish<T extends HsUserRef & { email: string }>(
  users: T[],
): T[] {
  const seen = new Map<string, number>();
  for (const u of users)
    seen.set(personName(u), (seen.get(personName(u)) ?? 0) + 1);
  return users.map((u) => {
    if (seen.get(personName(u)) === 1) return u;
    const hint = u.email || (u.name !== personName(u) ? u.name : "");
    return hint ? { ...u, displayName: `${personName(u)} (${hint})` } : u;
  });
}

export const tagName = (tag: string) => tag.replace(/^tag:/, "");

export const offersExit = (n: HsNode) => n.advertisedRoutes.some(isExitRoute);
export const isExitNode = (n: HsNode) => n.enabledRoutes.some(isExitRoute);
export const subnets = (routes: string[]) =>
  routes.filter((r) => !isExitRoute(r));

/** Routes that the device offers but nobody has approved yet. */
export const pendingSubnets = (n: HsNode) =>
  subnets(n.advertisedRoutes).filter((r) => !n.enabledRoutes.includes(r));
export const exitPending = (n: HsNode) => offersExit(n) && !isExitNode(n);

type Compare = I18n["byName"];

/** Position of each text in the order of `byName`; equal ones share it. */
function rank(texts: string[], byName: Compare): Map<string, number> {
  const ranks = new Map<string, number>();
  let last: string | undefined;
  let position = 0;
  for (const text of [...new Set(texts)].sort(byName)) {
    if (last !== undefined && byName(last, text) !== 0) position++;
    ranks.set((last = text), position);
  }
  return ranks;
}

type Ranks = WeakMap<Compare, Map<string, number>>;
const nameRanks: Ranks = new WeakMap();
const titleRanks: Ranks = new WeakMap();

/**
 * Compares by a text such as the name. Comparing in the order of a language is
 * slow, and names hardly ever change, so their order is kept and only worked
 * out again for new ones.
 */
function ranked<T>(
  kept: Ranks,
  list: T[],
  textOf: (item: T) => string,
  byName: Compare,
) {
  let ranks = kept.get(byName);
  if (!ranks || list.some((item) => !ranks!.has(textOf(item))))
    kept.set(byName, (ranks = rank(list.map(textOf), byName)));
  const known = ranks;
  return (a: T, b: T) => known.get(textOf(a))! - known.get(textOf(b))!;
}
const nameOf = (node: HsNode) => node.name;
const titleOf = (group: NodeGroup) => group.title;

export type NodeGroup = {
  id: string;
  title: string;
  kind: "person" | "tag";
  nodes: HsNode[];
};

/** Tagged devices first by tag, then all others by person. */
export function groupNodes(nodes: HsNode[], { t, byName }: I18n): NodeGroup[] {
  const groups = new Map<string, NodeGroup>();
  for (const node of nodes) {
    const tag = node.tags[0];
    const [id, title, kind] = tag
      ? ([tag, tagName(tag), "tag"] as const)
      : node.owner
        ? ([node.owner.id, personName(node.owner), "person"] as const)
        : (["-", t("common.ownerless"), "tag"] as const);
    const group = groups.get(id) ?? { id, title, kind, nodes: [] };
    group.nodes.push(node);
    groups.set(id, group);
  }
  const byRank = ranked(nameRanks, nodes, nameOf, byName);
  for (const group of groups.values()) group.nodes.sort(byRank);
  const list = [...groups.values()];
  const byTitle = ranked(titleRanks, list, titleOf, byName);
  return list.sort(
    (a, b) =>
      Number(b.kind === "tag") - Number(a.kind === "tag") || byTitle(a, b),
  );
}

export const STATUSES = [
  "online",
  "offline",
  "expired",
  "pending",
  "blocked",
  "update",
  "unused",
] as const;
export const ROUTE_KINDS = ["exit", "subnet", "waiting"] as const;
export const SORTS = ["name", "ip", "version", "seen"] as const;
export type NodeSort = (typeof SORTS)[number];

export type NodeFilter = {
  /** ID of the person. */
  person?: string | null;
  tag?: string | null;
  status?: string | null;
  routes?: string | null;
};

/** After this many days nobody is likely to miss a device. */
export const UNUSED_DAYS = 90;
export const isUnused = (node: HsNode) =>
  !node.online &&
  // Whoever was never online may have joined only just now.
  daysUntil(node.lastSeen ?? node.created) <= -UNUSED_DAYS;

const HAS_STATUS: Record<(typeof STATUSES)[number], (node: HsNode) => boolean> =
  {
    online: (n) => n.online,
    offline: (n) => !n.online,
    expired: (n) => n.expired,
    pending: (n) => !n.approved && !n.blocked,
    blocked: (n) => !!n.blocked,
    update: (n) => n.updateAvailable,
    unused: isUnused,
  };
const HAS_ROUTES: Record<
  (typeof ROUTE_KINDS)[number],
  (node: HsNode) => boolean
> = {
  exit: isExitNode,
  subnet: (n) => subnets(n.enabledRoutes).length > 0,
  waiting: (n) => pendingSubnets(n).length > 0 || exitPending(n),
};

export function filterNodes(nodes: HsNode[], filter: NodeFilter): HsNode[] {
  const status = STATUSES.find((s) => s === filter.status);
  const routes = ROUTE_KINDS.find((r) => r === filter.routes);
  return nodes.filter(
    (n) =>
      (!filter.person || (n.owner?.id === filter.person && !n.tags.length)) &&
      (!filter.tag || n.tags.includes(filter.tag)) &&
      (!status || HAS_STATUS[status](n)) &&
      (!routes || HAS_ROUTES[routes](n)),
  );
}

const GOOD = [
  "offline",
  "expired",
  "pending",
  "blocked",
  "update",
  "unused",
  "waiting",
] as const;

/**
 * Filters whose empty result is good news, for example that every device is
 * online. null: with this filter, nothing found just means nothing found.
 */
export function goodNews(
  filter: NodeFilter,
  nodes: HsNode[],
): (typeof GOOD)[number] | null {
  const active = Object.values(filter).filter(Boolean);
  if (active.length !== 1) return null;
  const found =
    GOOD.find((g) => g === (filter.status ?? filter.routes)) ?? null;
  // Up to 0.29 nobody knows the versions, and then there is nothing to praise.
  if (found === "update" && nodes.every((n) => n.clientVersion === null))
    return null;
  return found;
}

/** Sorts as text: devices without an address first, then IPv4, then IPv6. */
const address = (node: HsNode) => {
  const prefix = parsePrefix(node.addresses[0] ?? "");
  return prefix ? prefix.family + prefix.bits : "";
};
/** Whoever is online was seen just now. */
const seen = (node: HsNode) =>
  node.online ? Infinity : node.lastSeen ? Date.parse(node.lastSeen) : 0;

/** Oldest version first, as that is what people look for; last seen first. */
export function sortNodes(
  nodes: HsNode[],
  by: NodeSort,
  { byName }: I18n,
): HsNode[] {
  const sorted = [...nodes].sort(ranked(nameRanks, nodes, nameOf, byName));
  if (by === "name") return sorted;
  // Sorting is stable, so the same value leaves devices in order of name.
  const values = new Map<HsNode, number | string>();
  if (by === "version") {
    const versions = rank(
      sorted.map((n) => n.clientVersion ?? ""),
      byName,
    );
    for (const n of sorted)
      values.set(
        n,
        n.clientVersion ? versions.get(n.clientVersion)! : Infinity,
      );
  } else
    for (const n of sorted) values.set(n, by === "ip" ? address(n) : -seen(n));
  return sorted.sort((a, b) => {
    const [x, y] = [values.get(a)!, values.get(b)!];
    return x < y ? -1 : x > y ? 1 : 0;
  });
}

export function searchNodes(nodes: HsNode[], query: string): HsNode[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return nodes;
  return nodes.filter((n) => {
    const text = [
      n.name,
      n.hostname,
      n.owner?.name,
      n.owner?.displayName,
      n.os,
      n.online ? "online" : "offline",
      ...n.addresses,
      ...n.tags,
      ...n.enabledRoutes,
    ]
      .join(" ")
      .toLowerCase();
    return words.every((w) => text.includes(w));
  });
}
