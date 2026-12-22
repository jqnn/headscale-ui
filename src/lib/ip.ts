import ipaddr from "ipaddr.js";

export type Prefix = { bits: string; length: number; family: "ipv4" | "ipv6" };

/** Liest "10.0.0.1" oder "10.0.0.0/8". */
export function parsePrefix(text: string): Prefix | null {
  const [address = "", length] = text.split("/");
  if (
    !ipaddr.isValid(address) ||
    (ipaddr.IPv4.isValid(address) &&
      !ipaddr.IPv4.isValidFourPartDecimal(address))
  )
    return null;
  const parsed = ipaddr.parse(address);
  const family = parsed.kind();
  const max = family === "ipv4" ? 32 : 128;
  const size = length === undefined ? max : Number(length);
  if (!/^\d+$/.test(length ?? "0") || size > max) return null;
  const bits = parsed
    .toByteArray()
    .map((byte) => byte.toString(2).padStart(8, "0"))
    .join("");
  return { bits, length: size, family };
}

export const isIp = (text: string) =>
  !text.includes("/") && parsePrefix(text) !== null;
export const isCidr = (text: string) =>
  text.includes("/") && parsePrefix(text) !== null;

export function overlaps(a: Prefix, b: Prefix): boolean {
  if (a.family !== b.family) return false;
  const shared = Math.min(a.length, b.length);
  return a.bits.slice(0, shared) === b.bits.slice(0, shared);
}

export function contains(outer: Prefix, inner: Prefix): boolean {
  return outer.length <= inner.length && overlaps(outer, inner);
}

export const isExitRoute = (route: string) =>
  route === "0.0.0.0/0" || route === "::/0";
