import type { HsUser } from "~/lib/headscale-types";
import { listing } from "~/lib/format";
import { personName, tagName } from "~/lib/nodes";
import { reachFrom, type Network } from "./evaluate";
import type { Policy } from "./model";

/** Übersetzt Regeln in Worte, die ohne Vorwissen verständlich sind. */

export const SERVICES = [
  { name: "SSH", ports: "22" },
  { name: "Webseiten", ports: "80,443" },
  { name: "Dateifreigabe", ports: "445" },
  { name: "Remotedesktop", ports: "3389" },
  { name: "DNS", ports: "53" },
] as const;

export function portsText(ports: string | string[]): string {
  const list = (Array.isArray(ports) ? ports : ports.split(","))
    .map((p) => p.trim())
    .filter(Boolean);
  if (!list.length || list.includes("*")) return "alle Dienste";
  const left = new Set(list);
  const names: string[] = [];
  for (const { name, ports: known } of SERVICES) {
    const parts = known.split(",");
    if (!parts.every((p) => left.has(p))) continue;
    names.push(name);
    parts.forEach((p) => left.delete(p));
  }
  const rest = [...left];
  if (rest.length)
    names.push(`${rest.length === 1 ? "Port" : "Ports"} ${rest.join(", ")}`);
  return listing(names);
}

export function selectorText(
  selector: string,
  users: HsUser[],
  side: "src" | "dst",
): string {
  switch (selector) {
    case "*":
      return side === "src" ? "Alle" : "alles";
    case "autogroup:member":
      return side === "src" ? "Alle Personen" : "alle persönlichen Geräte";
    case "autogroup:self":
      return "die eigenen Geräte";
    case "autogroup:tagged":
      return side === "src" ? "Alle Geräte mit Tag" : "alle Geräte mit Tag";
    case "autogroup:internet":
      return "das Internet über Exit-Nodes";
    case "autogroup:danger-all":
      return "Alle, auch von außerhalb";
  }
  if (selector.startsWith("tag:")) return tagName(selector);
  if (selector.startsWith("group:")) return selector.slice(6);
  if (selector.includes("@")) {
    const user = users.find(
      (u) => selector === `${u.name}@` || (u.email && u.email === selector),
    );
    return user ? personName(user) : selector.replace(/@$/, "");
  }
  return selector;
}

/** Wie eine Person in den Regeln heißt. */
export const userSelector = (user: HsUser) =>
  user.provider === "oidc" && user.email ? user.email : `${user.name}@`;

export type Visitor = { name: string; ports: string[]; partial: boolean };

/** Wer ein Gerät erreichen darf, nach Person oder Tag zusammengefasst. */
export function visitorsOf(
  policy: Policy,
  net: Network,
  nodeId: string,
): Visitor[] {
  const groups = new Map<
    string,
    { name: string; ports: Set<string>; reached: number; size: number }
  >();
  for (const from of net.nodes) {
    if (from.id === nodeId) continue;
    const key = from.tags[0] ?? from.owner?.id ?? "-";
    const name = from.tags[0]
      ? tagName(from.tags[0])
      : from.owner
        ? personName(from.owner)
        : "Ohne Besitzer";
    const group = groups.get(key) ?? {
      name,
      ports: new Set(),
      reached: 0,
      size: 0,
    };
    group.size++;
    const hit = reachFrom(policy, net, from.id).find(
      (t) => t.kind === "node" && t.node.id === nodeId,
    );
    if (hit) {
      group.reached++;
      hit.ports.forEach((p) => group.ports.add(p));
    }
    groups.set(key, group);
  }
  return [...groups.values()]
    .filter((g) => g.reached > 0)
    .map((g) => ({
      name: g.name,
      ports: g.ports.has("*") ? ["*"] : [...g.ports],
      partial: g.reached < g.size,
    }));
}

/** "Mira und Theo: alle Dienste. Ruth: Webseiten." */
export function visitorsText(visitors: Visitor[]): string {
  if (!visitors.length) return "Niemand, solange keine Regel es erlaubt.";
  const byPorts = new Map<string, string[]>();
  for (const v of visitors) {
    const text = portsText(v.ports);
    const name = v.partial ? `${v.name} (teilweise)` : v.name;
    byPorts.set(text, [...(byPorts.get(text) ?? []), name]);
  }
  return [...byPorts]
    .map(([ports, names]) => `${listing(names)}: ${ports}.`)
    .join(" ");
}
