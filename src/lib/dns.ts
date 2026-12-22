import type { I18n } from "~/i18n";
import { rejectedRecord, type DnsRecord } from "~/lib/config/records";
import type { HsNode } from "~/lib/headscale-types";

export const PROVIDERS = [
  {
    id: "cloudflare",
    title: "Cloudflare",
    text: "dns.fast",
    servers: [
      "1.1.1.1",
      "1.0.0.1",
      "2606:4700:4700::1111",
      "2606:4700:4700::1001",
    ],
  },
  {
    id: "quad9",
    title: "Quad9",
    text: "dns.blocksMalware",
    servers: ["9.9.9.9", "149.112.112.112", "2620:fe::fe", "2620:fe::9"],
  },
  {
    id: "adguard",
    title: "AdGuard",
    text: "dns.blocksAds",
    servers: [
      "94.140.14.14",
      "94.140.15.15",
      "2a10:50c0::ad1:ff",
      "2a10:50c0::ad2:ff",
    ],
  },
] as const;

/** Anbieter, zu dem alle eingetragenen Server gehören. */
export const providerOf = (servers: string[]) =>
  servers.length
    ? PROVIDERS.find((p) =>
        servers.every((s) => (p.servers as readonly string[]).includes(s)),
      )
    : undefined;

export type OwnName = {
  name: string;
  values: string[];
  node: HsNode | null;
  /** Warum Headscale diesen Namen nicht annimmt. */
  problem: string | null;
};

/** Fasst A- und AAAA-Einträge zusammen und erkennt eigene Geräte. */
export function ownNames(
  records: DnsRecord[],
  nodes: HsNode[],
  i18n: I18n,
): OwnName[] {
  const names = new Map<string, string[]>();
  for (const { name, value } of records)
    names.set(name, [...(names.get(name) ?? []), value]);
  return [...names].map(([name, values]) => ({
    name,
    values,
    node:
      nodes.find((n) => values.every((v) => n.addresses.includes(v))) ?? null,
    problem:
      records
        .filter((r) => r.name === name)
        .map((r) => rejectedRecord(r, i18n))
        .find(Boolean) ?? null,
  }));
}

export const recordsFor = (name: string, addresses: string[]): DnsRecord[] =>
  addresses.map((value) => ({
    name,
    type: value.includes(":") ? "AAAA" : "A",
    value,
  }));

/** "fotos" wird zu "fotos.heim.internal", vollständige Namen bleiben. */
export function fullName(text: string, domain: string): string {
  const name = text.trim().toLowerCase().replace(/\.$/, "");
  return name && !name.includes(".") && domain ? `${name}.${domain}` : name;
}
