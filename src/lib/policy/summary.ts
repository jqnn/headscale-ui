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
): { text: string; gained: boolean }[] {
  const groups = groupNodes(nodes);
  const groupOf = (name: string) =>
    groups.find((g) => g.nodes.some((n) => n.name === name));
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
    const size = all
      ? start
        ? "Alle Geräte"
        : inner
          ? "sich gegenseitig"
          : "alle Geräte"
      : `${names.size} Geräte`;
    if (size === "sich gegenseitig") return size;
    return `${size} ${group.kind === "person" ? "von" : "mit Tag"} ${group.title}`;
  };

  return [...buckets.values()]
    .map(({ from, to, change: { before, after } }) => {
      const gained = widens(before, after);
      const how = !after
        ? " nicht mehr"
        : before
          ? ` ${gained ? "jetzt" : "nur noch"} über ${portsText(after)}`
          : after === "*"
            ? ""
            : ` über ${portsText(after)}`;
      return {
        gained,
        size: from.size * to.size,
        text: `${name(from, true, to)} ${from.size === 1 ? "erreicht" : "erreichen"} ${name(to, false, from)}${how}`,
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
