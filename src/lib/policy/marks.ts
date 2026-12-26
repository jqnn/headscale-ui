import { findNodeAtLocation, parseTree, type Node } from "jsonc-parser";

/**
 * Notes that this interface leaves as comments inside a rule or a list:
 * Headscale ignores them, and they stay with what they are about when that is
 * moved, copied or brought back from the history.
 */

/** Where the comments of the entry itself can be, not those of its lists. */
function gapsOf({ offset, length, children = [] }: Node): [number, number][] {
  const edges = [
    offset + 1,
    ...children.flatMap((c) => [c.offset, c.offset + c.length]),
    offset + length - 1,
  ];
  return edges.flatMap((start, i): [number, number][] =>
    i % 2 ? [] : [[start, edges[i + 1]!]],
  );
}

function find(text: string, node: Node, name: string) {
  const mark = new RegExp(
    `//[^\\S\\n]*headscale-ui: ${name} ([^\\n]*)|/\\*\\s*headscale-ui: ${name} (.*?)\\s*\\*/`,
  );
  for (const [start, end] of gapsOf(node)) {
    const found = mark.exec(text.slice(start, end));
    if (found)
      return {
        value: (found[1] ?? found[2]!).trim(),
        start: start + found.index,
        end: start + found.index + found[0].length,
      };
  }
  return null;
}

const treeOf = (text: string) =>
  parseTree(text, [], { allowTrailingComma: true });

/** The notes of this name in all entries of a section, by position or key. */
export function marksIn(
  text: string,
  section: string,
  name: string,
): Map<string, string> {
  const marks = new Map<string, string>();
  if (!text.includes(`headscale-ui: ${name}`)) return marks;
  const tree = treeOf(text);
  const list = tree && findNodeAtLocation(tree, [section]);
  list?.children?.forEach((child, i) => {
    const [key, node] =
      child.type === "property"
        ? [String(child.children?.[0]?.value), child.children?.[1]]
        : [String(i), child];
    const mark = node && find(text, node, name);
    if (mark) marks.set(key, mark.value);
  });
  return marks;
}

/** Leaves a note, changes it or takes it away (undefined). */
export function setMark(
  text: string,
  path: (string | number)[],
  name: string,
  value: string | undefined,
): string {
  const tree = treeOf(text);
  const node = tree && findNodeAtLocation(tree, path);
  if (node?.type !== "object" && node?.type !== "array") return text;
  const known = find(text, node, name);
  if (known) {
    const before = text.slice(0, known.start);
    const after = text.slice(known.end);
    if (value !== undefined)
      return (
        before +
        text.slice(known.start, known.end).replace(known.value, () => value) +
        after
      );
    // Together with the space that was only there because of it.
    return /\n[^\S\n]*$/.test(before)
      ? before.replace(/\n[^\S\n]*$/, "") + after
      : before + after.replace(/^[^\S\n]+/, "");
  }
  if (value === undefined) return text;
  const start = node.offset + 1;
  const space = /^\s*/.exec(text.slice(start))![0];
  const line = space.lastIndexOf("\n");
  const mark = `headscale-ui: ${name} ${value}`;
  return (
    text.slice(0, start) +
    (line < 0
      ? // Everything is on one line, and the rest of it must not vanish.
        `/* ${mark} */ `
      : `${space.slice(line)}// ${mark}`) +
    text.slice(start)
  );
}
