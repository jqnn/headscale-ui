import type { HsAuthKey } from "~/lib/headscale-types";

export const KEY_KINDS = ["once", "reusable", "ephemeral"] as const;

const HAS_KIND: Record<
  (typeof KEY_KINDS)[number],
  (key: HsAuthKey) => boolean
> = {
  once: (k) => !k.reusable,
  reusable: (k) => k.reusable,
  ephemeral: (k) => k.ephemeral,
};

export function filterKeys(
  keys: HsAuthKey[],
  {
    owner,
    kind,
  }: {
    /** ID of the person, "tags" for keys whose devices get tags. */
    owner: string | null;
    kind: string | null;
  },
): HsAuthKey[] {
  const has = KEY_KINDS.find((k) => k === kind);
  return keys.filter(
    (k) =>
      (!owner ||
        (owner === "tags"
          ? k.tags.length > 0
          : k.user?.id === owner && !k.tags.length)) &&
      (!has || HAS_KIND[has](k)),
  );
}
