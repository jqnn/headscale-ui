import ipaddr from "ipaddr.js";

export type Prefix = Readonly<{
  bits: string;
  length: number;
  family: "ipv4" | "ipv6";
}>;

const BYTES = Array.from({ length: 256 }, (_, byte) =>
  byte.toString(2).padStart(8, "0"),
);

const known = new Map<string, Prefix | null>();

/**
 * Reads "10.0.0.1" or "10.0.0.0/8". The same few addresses are asked for over
 * and over again, and taking them apart is slow, so the answers are kept.
 */
export function parsePrefix(text: string): Prefix | null {
  let prefix = known.get(text);
  if (prefix === undefined) {
    if (known.size > 50_000) known.clear();
    known.set(text, (prefix = read(text)));
  }
  return prefix;
}

function read(text: string): Prefix | null {
  const [address = "", length] = text.split("/");
  const bytes = bytesOf(address);
  if (!bytes) return null;
  const max = bytes.length * 8;
  const size = length === undefined ? max : Number(length);
  if (!/^\d+$/.test(length ?? "0") || size > max) return null;
  return {
    bits: bytes.map((byte) => BYTES[byte]).join(""),
    length: size,
    family: max === 32 ? "ipv4" : "ipv6",
  };
}

function bytesOf(address: string): number[] | null {
  if (ipaddr.IPv4.isValidFourPartDecimal(address))
    return address.split(".").map(Number);
  // Also accepted for IPv4 are "10.1" or "0x0a000001", which nobody means.
  return ipaddr.IPv6.isValid(address)
    ? ipaddr.IPv6.parse(address).toByteArray()
    : null;
}

export const isIp = (text: string) =>
  !text.includes("/") && parsePrefix(text) !== null;
export const isCidr = (text: string) =>
  text.includes("/") && parsePrefix(text) !== null;

export function overlaps(a: Prefix, b: Prefix): boolean {
  if (a.family !== b.family) return false;
  const shared = Math.min(a.length, b.length);
  return a.bits.startsWith(b.bits.slice(0, shared));
}

export function contains(outer: Prefix, inner: Prefix): boolean {
  return outer.length <= inner.length && overlaps(outer, inner);
}

export const isExitRoute = (route: string) =>
  route === "0.0.0.0/0" || route === "::/0";

/** Whether a host can only be reached from the same computer or home network. */
export function isLocalHost(host: string): boolean {
  const name = host.replace(/^\[|\]$/g, "").toLowerCase();
  if (ipaddr.isValid(name)) return ipaddr.process(name).range() !== "unicast";
  return (
    !name.includes(".") ||
    /\.(local|lan|home|internal|intranet|localdomain|home\.arpa)$/.test(name)
  );
}
