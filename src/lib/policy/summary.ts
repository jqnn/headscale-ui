import type { I18n } from "~/i18n";
import type { HsNode } from "~/lib/headscale-types";
import { groupNodes } from "~/lib/nodes";
import { portsText } from "./describe";
import type { ReachChange } from "./evaluate";

/**
 * Fasst Änderungen nach Person und Tag zusammen: "Geräte von Mira erreichen
 * pc-theo nicht mehr" statt einer Zeile je Gerätepaar.
 */
export function summarize(
  changes: ReachChange[],
  nodes: HsNode[],
  i18n: I18n,
): { text: string; gained: boolean }[] {
  const { t } = i18n;
  const groups = groupNodes(nodes, i18n);
  // If names are the same, the first group counts.
  const groupByName = new Map(
    [...groups].reverse().flatMap((g) => g.nodes.map((n) => [n.name, g])),
  );
  const groupOf = (name: string) => groupByName.get(name);
  const buckets = new Map<
    string,
    { from: Set<string>; to: Set<string>; change: ReachChange }
  >();
  for (const change of changes) {
    const key = [
      groupOf(change.from.name)?.id,
      groupOf(change.to)?.id ?? change.to,
      change.before,
      change.after,
    ].join("|");
    const bucket = buckets.get(key) ?? {
      from: new Set(),
      to: new Set(),
      change,
    };
    bucket.from.add(change.from.name);
    bucket.to.add(change.to);
    buckets.set(key, bucket);
  }

  /** Ein Gerät beim Namen, mehrere über ihre Person oder ihren Tag. */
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
    // Innerhalb derselben Gruppe erreicht jedes Gerät nur die anderen.
    const inner = group.nodes.some((n) => other.has(n.name));
    if (all && inner && !start) return t("policy.eachOther");
    return t("policy.groupOf", {
      size: all ? (start ? "start" : "middle") : "some",
      n: names.size,
      kind: group.kind,
      name: group.title,
    });
  };

  return [...buckets.values()]
    .map(({ from, to, change: { before, after } }) => {
      const gained = widens(before, after);
      const change = !after
        ? "lost"
        : before
          ? gained
            ? "more"
            : "less"
          : after === "*"
            ? "newAll"
            : "new";
      return {
        gained,
        size: from.size * to.size,
        text: t(`policy.change.${change}`, {
          n: from.size,
          from: name(from, true, to),
          to: name(to, false, from),
          ports: portsText(after, i18n),
        }),
      };
    })
    .sort((a, b) => Number(b.gained) - Number(a.gained) || b.size - a.size)
    .map(({ text, gained }) => ({ text, gained }));
}

/** Kommt etwas dazu, ohne dass etwas wegfällt? */
function widens(before: string, after: string): boolean {
  if (!after) return false;
  if (after === "*") return true;
  if (before === "*") return false;
  const now = after.split(", ");
  return before.split(", ").every((p) => !p || now.includes(p));
}
