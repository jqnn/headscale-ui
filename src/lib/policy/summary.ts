import type { I18n } from "~/i18n";
import type { HsNode } from "~/lib/headscale-types";
import { groupNodes } from "~/lib/nodes";
import { portsText } from "./describe";
import type { ReachChange } from "./evaluate";

/**
 * Groups changes by person and tag: "Mira's devices can no longer reach
 * pc-theo" instead of one line per pair of devices. The most important `limit`
 * ones are put into words, `more` says how many are left.
 */
export function summarize(
  changes: ReachChange[],
  nodes: HsNode[],
  i18n: I18n,
  limit = Infinity,
): { lines: { text: string; gained: boolean }[]; more: number } {
  const { t } = i18n;
  const groups = groupNodes(nodes, i18n);
  // If names are the same, the first group counts.
  const groupByName = new Map(
    [...groups].reverse().flatMap((g) => g.nodes.map((n) => [n.name, g])),
  );
  const groupOf = (name: string) => groupByName.get(name);
  const buckets = new Map<string, ReachChange[]>();
  for (const change of changes) {
    // Everything within a block belongs to the same group.
    const [from, to] = [change.from[0]!.name, change.to[0]!];
    const key = `${groupOf(from)?.id}|${groupOf(to)?.id ?? to}|${change.before}|${change.after}`;
    const bucket = buckets.get(key);
    if (bucket) bucket.push(change);
    else buckets.set(key, [change]);
  }

  /** One device by its name, several by their person or tag. */
  const name = (
    names: Set<string>,
    start: boolean,
    other: Set<string>,
  ): string => {
    const [first = ""] = names;
    if (names.size === 1) return first;
    const group = groupOf(first);
    if (!group) return first;
    const all = group.nodes.length === names.size;
    // Within the same group, each device only reaches the others.
    const inner = group.nodes.some((n) => other.has(n.name));
    if (all && inner && !start) return t("policy.eachOther");
    return t("policy.groupOf", {
      size: all ? (start ? "start" : "middle") : "some",
      n: names.size,
      kind: group.kind,
      name: group.title,
    });
  };

  const describe = (blocks: ReachChange[], gained: boolean) => {
    const { before, after } = blocks[0]!;
    const [from, to] = [union(blocks, "from"), union(blocks, "to")];
    const change = !after
      ? "lost"
      : before
        ? gained
          ? "more"
          : "less"
        : after === "*"
          ? "newAll"
          : "new";
    return t(`policy.change.${change}`, {
      n: from.size,
      from: name(from, true, to),
      to: name(to, false, from),
      ports: portsText(after, i18n),
    });
  };

  const sorted = [...buckets.values()]
    .map((blocks) => ({
      blocks,
      gained: widens(blocks[0]!.before, blocks[0]!.after),
      size: count(blocks, "from") * count(blocks, "to"),
    }))
    .sort((a, b) => Number(b.gained) - Number(a.gained) || b.size - a.size);
  return {
    lines: sorted.slice(0, limit).map(({ blocks, gained }) => ({
      text: describe(blocks, gained),
      gained,
    })),
    more: Math.max(0, sorted.length - limit),
  };
}

type Side = "from" | "to";

function union(blocks: ReachChange[], side: Side): Set<string> {
  const names = new Set<string>();
  // Many blocks share one list, and that one only counts once.
  for (const list of new Set(blocks.map((b) => b[side])))
    for (const entry of list)
      names.add(typeof entry === "string" ? entry : entry.name);
  return names;
}

const count = (blocks: ReachChange[], side: Side) =>
  blocks.length === 1 ? blocks[0]![side].length : union(blocks, side).size;

/** Is something added without anything being removed? */
function widens(before: string, after: string): boolean {
  if (!after) return false;
  if (after === "*") return true;
  if (before === "*") return false;
  const now = after.split(", ");
  return before.split(", ").every((p) => !p || now.includes(p));
}
