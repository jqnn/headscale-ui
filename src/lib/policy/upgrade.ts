import { contains, parsePrefix } from "~/lib/ip";
import { strings, type Policy } from "./model";

const TAILSCALE = ["100.64.0.0/10", "fd7a:115c:a1e0::/48"].map((range) =>
  parsePrefix(range)!,
);
/** Hier liegen übersetzte IPv4-Netze (4via6), die sind erlaubt. */
const VIA6 = parsePrefix("fd7a:115c:a1e0:b1a::/64")!;

const isTagged = (selector: string) =>
  selector.startsWith("tag:") || selector === "autogroup:tagged";
const list = <T>(value: T[] | undefined): T[] =>
  Array.isArray(value) ? value.filter(Boolean) : [];

/**
 * Regeln, die 0.29 noch annimmt, mit denen 0.30 aber nicht startet. Nach dem
 * Update kommt man über die API nicht mehr an sie heran, deshalb die Warnung
 * vorher.
 */
export function rejectedBy30(policy: Policy): string[] {
  const found: string[] = [];

  for (const { action, src, dst } of list(policy.ssh)) {
    if (strings(dst).includes("autogroup:member"))
      found.push(
        "SSH: „Alle persönlichen Geräte“ geht nicht mehr als Ziel. Nimm „Die eigenen Geräte“ oder einen Tag.",
      );
    if (action === "check" && strings(src).some(isTagged))
      found.push(
        "SSH: Geräte mit Tag können sich nicht im Browser bestätigen. Schalte die Bestätigung in dieser Regel aus.",
      );
  }

  for (const { ip, via, dst } of list(policy.grants)) {
    for (const entry of strings(ip).filter((e) => e.includes(",")))
      found.push(
        `grants: „${entry}“ muss je Port ein eigener Eintrag unter ip sein.`,
      );
    if (!strings(via).length) continue;
    for (const target of strings(dst)) {
      if (target === "autogroup:internet") continue;
      const prefix = parsePrefix(String(policy.hosts?.[target] ?? target));
      const inside =
        prefix &&
        TAILSCALE.some((range) => contains(range, prefix)) &&
        !contains(VIA6, prefix);
      if (!prefix || inside)
        found.push(
          `grants: Zusammen mit via geht „${target}“ nicht als Ziel, nur Netze hinter einem Gerät und autogroup:internet.`,
        );
    }
  }

  for (const [kind, lists] of [
    ["groups", policy.groups],
    ["tagOwners", policy.tagOwners],
  ] as const)
    for (const [name, members] of Object.entries(lists ?? {}))
      for (const member of strings(members))
        if (member.startsWith("user:*@"))
          found.push(
            `${kind}: „${member}“ in ${name} geht nicht mehr. Trag die Personen einzeln ein.`,
          );

  for (const route of Object.keys(policy.autoApprovers?.routes ?? {})) {
    const prefix = parsePrefix(route);
    if (prefix?.bits.slice(prefix.length).includes("1"))
      found.push(
        `autoApprovers: „${route}“ muss die Anfangsadresse des Netzes nennen.`,
      );
  }

  return [...new Set(found)];
}
