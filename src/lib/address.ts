import ipaddr from "ipaddr.js";

import type { I18n } from "~/i18n";
import { contains, parsePrefix } from "~/lib/ip";
import { renameSelector } from "~/lib/policy/model";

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

/** Rules name devices by their address, on its own or as the smallest range. */
export function moveAddress(text: string, from: string, to: string): string {
  const forms =
    family(from) === "v6"
      ? [(a: string) => `[${a}]`, (a: string) => `${a}/128`]
      : [(a: string) => a, (a: string) => `${a}/32`];
  // After a bare IPv6 address a colon continues it instead of naming ports,
  // so there only the whole string is a reference to this device.
  const bare =
    family(from) === "v6"
      ? text.replaceAll(`"${from}"`, () => `"${to}"`)
      : text;
  return forms.reduce(
    (rest, write) => renameSelector(rest, write(from), write(to)),
    bare,
  );
}
