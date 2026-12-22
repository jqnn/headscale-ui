/** Matches that do not overlap. */
export function findAll(
  text: string,
  query: string,
  caseSensitive: boolean,
): number[] {
  if (!query) return [];
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return [
    ...text.matchAll(new RegExp(escaped, caseSensitive ? "g" : "gi")),
  ].map((match) => match.index);
}

export function replaceAt(
  text: string,
  places: number[],
  length: number,
  replacement: string,
): string {
  let end = 0;
  const parts: string[] = [];
  for (const at of places) {
    parts.push(text.slice(end, at), replacement);
    end = at + length;
  }
  return parts.join("") + text.slice(end);
}
