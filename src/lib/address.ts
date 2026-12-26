import ipaddr from "ipaddr.js";
import { applyEdits, visit, type Edit } from "jsonc-parser";

import type { I18n } from "~/i18n";
import { contains, parsePrefix } from "~/lib/ip";
import { renameSelector, splitDst } from "~/lib/policy/model";

export type NewAddress = { from: string; to: string };

export const family = (address: string) =>
  address.includes(":") ? "v6" : "v4";

/** Tailscale needs these itself, so Headscale never gives them to a device. */
const RESERVED = [
  "100.100.100.100",
  "100.115.92.0/23",
  "fd7a:115c:a1e0::53",
  "fd7a:115c:a1e0:b1a::/64",
];

/** The way Headscale writes it. Anything that is not an address stays. */
export function tidyAddress(text: string): string {
  const address = text.trim().toLowerCase();
  return ipaddr.IPv6.isValid(address)
    ? ipaddr.IPv6.parse(address).toRFC5952String()
    : address;
}

/**
 * What speaks against giving a device this address. null: nothing.
 * `taken`: names of the other devices by their addresses.
 */
export function problemWithAddress(
  address: string,
  range: string,
  taken: ReadonlyMap<string, string>,
  { t }: I18n,
): string | null {
  const [one, all] = [parsePrefix(address), parsePrefix(range)];
  if (!one || address.includes("/")) return t("checks.ip");
  if (!all || !contains(all, one)) return t("errors.ipOutside", { range });
  const own = one.bits.slice(all.length);
  // The first and the last one belong to the range itself.
  if (
    /^(0+|1+)$/.test(own) ||
    RESERVED.some((reserved) => contains(parsePrefix(reserved)!, one))
  )
    return t("errors.ipReserved");
  const name = taken.get(address);
  return name === undefined ? null : t("errors.ipTaken", { name });
}

/**
 * In ACL destinations Headscale (like splitDst) takes the last colon as the
 * start of the ports, so there "<ipv6>:<ports>" names this address too.
 */
function moveInDestinations(text: string, from: string, to: string): string {
  const edits: Edit[] = [];
  visit(text, {
    onLiteralValue: (value, offset, length, _line, _column, path) => {
      const [acls, , dst, ...deeper] = path();
      if (
        acls === "acls" &&
        dst === "dst" &&
        deeper.length === 1 &&
        typeof value === "string" &&
        value.startsWith(`${from}:`) &&
        splitDst(value).target === from
      )
        edits.push({
          offset,
          length,
          content: JSON.stringify(to + value.slice(from.length)),
        });
    },
  });
  return applyEdits(text, edits);
}

/** Rules name devices by their address, on its own or as the smallest range. */
export function moveAddress(text: string, from: string, to: string): string {
  const v6 = family(from) === "v6";
  const forms = v6
    ? [(a: string) => `[${a}]`, (a: string) => `${a}/128`]
    : [(a: string) => a, (a: string) => `${a}/32`];
  // Outside ACL destinations a colon after a bare IPv6 address continues it
  // instead of naming ports, so there only the whole string counts.
  const start = v6
    ? moveInDestinations(text, from, to).replaceAll(
        `"${from}"`,
        () => `"${to}"`,
      )
    : text;
  return forms.reduce(
    (rest, write) => renameSelector(rest, write(from), write(to)),
    start,
  );
}
