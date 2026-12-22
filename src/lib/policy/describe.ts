import type { HsUser } from "~/lib/headscale-types";
import type { I18n } from "~/i18n";
import { personName, tagName } from "~/lib/nodes";
import { reachFrom, type Network } from "./evaluate";
import type { Policy } from "./model";

/** Übersetzt Regeln in Worte, die ohne Vorwissen verständlich sind. */

export const SERVICES = [
  { id: "ssh", ports: "22" },
  { id: "web", ports: "80,443" },
  { id: "files", ports: "445" },
  { id: "desktop", ports: "3389" },
  { id: "dns", ports: "53" },
] as const;

export function portsText(
  ports: string | string[],
  { t, listing }: I18n,
): string {
  const list = (Array.isArray(ports) ? ports : ports.split(","))
    .map((p) => p.trim())
    .filter(Boolean);
  if (!list.length || list.includes("*")) return t("policy.allServices");
  const left = new Set(list);
  const names: string[] = [];
  for (const { id, ports: known } of SERVICES) {
    const parts = known.split(",");
    if (!parts.every((p) => left.has(p))) continue;
    names.push(t(`policy.services.${id}`));
    parts.forEach((p) => left.delete(p));
  }
  const rest = [...left];
  if (rest.length)
    names.push(t("policy.ports", { n: rest.length, ports: rest.join(", ") }));
  return listing(names);
}

export function selectorText(
  selector: string,
  users: HsUser[],
  side: "src" | "dst",
  { t }: I18n,
): string {
  switch (selector) {
    case "*":
      return t(`policy.${side}.all`);
    case "autogroup:member":
      return t(`policy.${side}.member`);
    case "autogroup:self":
      return t("policy.self");
    case "autogroup:tagged":
      return t(`policy.${side}.tagged`);
    case "autogroup:internet":
      return t("policy.internet");
    case "autogroup:danger-all":
      return t("policy.dangerAll");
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
  { t }: I18n,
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
        : t("common.ownerless");
    const group = groups.get(key) ?? {
      name,
      ports: new Set(),
      reached: 0,
      size: 0,
    };
    group.size++;
    const hit = reachFrom(policy, net, from.id).find(
      (r) => r.kind === "node" && r.node.id === nodeId,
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
export function visitorsText(visitors: Visitor[], i18n: I18n): string {
  const { t, listing } = i18n;
  if (!visitors.length) return t("policy.noVisitors");
  const byPorts = new Map<string, string[]>();
  for (const v of visitors) {
    const text = portsText(v.ports, i18n);
    const name = v.partial ? t("policy.partly", { name: v.name }) : v.name;
    byPorts.set(text, [...(byPorts.get(text) ?? []), name]);
  }
  return [...byPorts]
    .map(([ports, names]) => `${listing(names)}: ${ports}.`)
    .join(" ");
}
