/**
 * Does the same for one item after the other and carries on if it fails for
 * one of them. Returns the items it failed for.
 */
export async function inTurn<T>(
  items: T[],
  step: (item: T, index: number) => Promise<unknown>,
): Promise<{ item: T; error: unknown }[]> {
  const failed: { item: T; error: unknown }[] = [];
  for (const [index, item] of items.entries())
    await step(item, index).catch((error: unknown) =>
      failed.push({ item, error }),
    );
  return failed;
}
