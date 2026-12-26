/** Numbers and, for a preview, what follows them. null: a self-built one. */
function read(version: string) {
  const match = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/.exec(version);
  return match
    ? {
        numbers: [Number(match[1]), Number(match[2]), Number(match[3])],
        preview: match[4] ?? null,
      }
    : null;
}

/** Whether `version` came out after `current`. Never for self-built ones. */
export function isNewer(version: string, current: string): boolean {
  const [a, b] = [read(version), read(current)];
  if (!a || !b) return false;
  for (const [i, number] of a.numbers.entries())
    if (number !== b.numbers[i]) return number > b.numbers[i]!;
  // The finished version follows its own previews.
  if (a.preview === null || b.preview === null)
    return a.preview === null && b.preview !== null;
  return a.preview.localeCompare(b.preview, "en", { numeric: true }) > 0;
}
