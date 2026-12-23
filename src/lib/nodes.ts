import type { I18n } from "~/i18n";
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
  for (const group of groups.values())
    group.nodes.sort((a, b) => byName(a.name, b.name));
  return [...groups.values()].sort(
    (a, b) =>
      Number(b.kind === "tag") - Number(a.kind === "tag") ||
      byName(a.title, b.title),
  );
}

export const STATUSES = [
  "online",
  "offline",
  "expired",
  "pending",
  "update",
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

const HAS_STATUS: Record<(typeof STATUSES)[number], (node: HsNode) => boolean> =
  {
    online: (n) => n.online,
    offline: (n) => !n.online,
    expired: (n) => n.expired,
    pending: (n) => !n.approved,
    update: (n) => n.updateAvailable,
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

const GOOD = ["offline", "expired", "pending", "update", "waiting"] as const;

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

const addressBits = (node: HsNode) =>
  parsePrefix(node.addresses[0] ?? "")?.bits ?? "";
/** Whoever is online was seen just now. */
const seen = (node: HsNode) =>
  node.online ? Infinity : node.lastSeen ? Date.parse(node.lastSeen) : 0;

/** Oldest version first, as that is what people look for; last seen first. */
export function sortNodes(
  nodes: HsNode[],
  by: NodeSort,
  { byName }: I18n,
): HsNode[] {
  const compare: Record<NodeSort, (a: HsNode, b: HsNode) => number> = {
    name: () => 0,
    ip: (a, b) =>
      addressBits(a).length - addressBits(b).length ||
      addressBits(a).localeCompare(addressBits(b)),
    version: (a, b) =>
      Number(!a.clientVersion) - Number(!b.clientVersion) ||
      byName(a.clientVersion ?? "", b.clientVersion ?? ""),
    // Subtracting infinity from infinity would give NaN.
    seen: (a, b) => (seen(a) === seen(b) ? 0 : seen(b) - seen(a)),
  };
  return [...nodes].sort((a, b) => compare[by](a, b) || byName(a.name, b.name));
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
