import type { HsNode, HsUserRef } from "~/lib/headscale-types";
import { isExitRoute } from "~/lib/ip";

export const personName = (user: HsUserRef) => user.displayName || user.name;

/**
 * Wer von Hand angelegte Personen und einen Identity Provider hat, bekommt
 * schnell zwei "mira". Dann steht die E-Mail-Adresse mit im Namen.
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

/** Routen, die das Gerät anbietet, die aber noch niemand erlaubt hat. */
export const pendingSubnets = (n: HsNode) =>
  subnets(n.advertisedRoutes).filter((r) => !n.enabledRoutes.includes(r));
export const exitPending = (n: HsNode) => offersExit(n) && !isExitNode(n);

export type NodeGroup = {
  id: string;
  title: string;
  kind: "person" | "tag";
  nodes: HsNode[];
};

/** Geräte mit Tags zuerst nach Tag, dann alle anderen nach Person. */
export function groupNodes(nodes: HsNode[]): NodeGroup[] {
  const groups = new Map<string, NodeGroup>();
  for (const node of nodes) {
    const tag = node.tags[0];
    const [id, title, kind] = tag
      ? ([tag, tagName(tag), "tag"] as const)
      : node.owner
        ? ([node.owner.id, personName(node.owner), "person"] as const)
        : (["-", "Ohne Besitzer", "tag"] as const);
    const group = groups.get(id) ?? { id, title, kind, nodes: [] };
    group.nodes.push(node);
    groups.set(id, group);
  }
  const byName = (a: string, b: string) =>
    a.localeCompare(b, "de", { numeric: true });
  for (const group of groups.values())
    group.nodes.sort((a, b) => byName(a.name, b.name));
  return [...groups.values()].sort(
    (a, b) =>
      Number(b.kind === "tag") - Number(a.kind === "tag") ||
      byName(a.title, b.title),
  );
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
