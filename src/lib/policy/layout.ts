import { hierarchy, pack } from "d3-hierarchy";

import type { I18n } from "~/i18n";
import type { HsNode } from "~/lib/headscale-types";
import { isExitRoute } from "~/lib/ip";
import { groupNodes } from "~/lib/nodes";

export type Spot = { x: number; y: number };
export type MapGroup = Spot & {
  id: string;
  title: string;
  kind: "person" | "tag";
  r: number;
};
export type MapNode = Spot & {
  node: HsNode;
  group: string;
  kind: "person" | "tag";
};
/** What lies behind a device: a shared network or the internet. */
export type MapEdge = Spot & { id: string; label: string; via: HsNode[] };
export type MapLayout = {
  groups: MapGroup[];
  nodes: MapNode[];
  edges: MapEdge[];
  height: number;
  /** Width that a device including its name may take up. */
  slot: number;
  edgeSlot: number;
};

const SPACE = 54;
const TITLE = 26;

/**
 * Arranges devices in circles per person and tag. Networks and the internet are
 * at the edge: on the right if there is room, otherwise at the bottom.
 */
export function layoutMap(
  nodes: HsNode[],
  width: number,
  minHeight: number,
  i18n: I18n,
): MapLayout {
  const ends = new Map<string, HsNode[]>();
  for (const node of nodes)
    for (const route of node.enabledRoutes) {
      const id = isExitRoute(route) ? "internet" : route;
      const via = ends.get(id) ?? [];
      if (!via.includes(node)) ends.set(id, [...via, node]);
    }
  const narrow = width < 640;
  const margin = ends.size === 0 ? 0 : narrow ? 110 : 170;

  type Datum = {
    id: string;
    title?: string;
    kind?: "person" | "tag";
    node?: HsNode;
    children?: Datum[];
  };
  const root = pack<Datum>()
    .radius(() => SPACE)
    .padding((d) => (d.depth === 0 ? 36 : 0))(
    hierarchy<Datum>({
      id: "root",
      children: groupNodes(nodes, i18n).map((g) => ({
        id: g.id,
        title: g.title,
        kind: g.kind,
        children: g.nodes.map((node) => ({ id: node.id, node })),
      })),
    }),
  );

  // The space for the group's name is added after packing.
  const inner = root.r + TITLE;
  const room = narrow ? width : width - margin;
  const scale = Math.min(1.15, room / (2 * inner));
  const drawn = 2 * inner * scale;
  const height = Math.max(minHeight, drawn + (narrow ? margin : 0));
  const cx = room / 2;
  const cy = (height - (narrow ? margin : 0)) / 2;
  const place = (x: number, y: number): Spot => ({
    x: cx + (x - root.x) * scale,
    y: cy + (y - root.y) * scale,
  });

  const groups = (root.children ?? []).map((g) => ({
    ...place(g.x, g.y),
    id: g.data.id,
    title: g.data.title ?? "",
    kind: g.data.kind ?? ("tag" as const),
    r: (g.r + 6) * scale,
  }));
  const spots = (root.children ?? []).flatMap((g) =>
    (g.children ?? []).map((leaf) => ({
      ...place(leaf.x, leaf.y),
      node: leaf.data.node!,
      group: g.data.title ?? "",
      kind: g.data.kind ?? ("tag" as const),
    })),
  );
  const list = [...ends].sort(
    ([a], [b]) => Number(a === "internet") - Number(b === "internet"),
  );
  const edges = list.map(([id, via], i) => ({
    id,
    label: id === "internet" ? "Internet" : id,
    via,
    ...(narrow
      ? { x: (width * (i + 0.5)) / list.length, y: height - margin / 2 - 6 }
      : { x: width - margin / 2, y: (height * (i + 0.5)) / list.length }),
  }));
  return {
    groups,
    nodes: spots,
    edges,
    height,
    slot: 2 * SPACE * scale,
    edgeSlot: narrow ? width / Math.max(1, list.length) : margin - 16,
  };
}
