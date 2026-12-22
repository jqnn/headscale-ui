import type { I18n } from "~/i18n";
import { contains, parsePrefix } from "~/lib/ip";
import { strings, type Policy } from "./model";

const TAILSCALE = ["100.64.0.0/10", "fd7a:115c:a1e0::/48"].map((range) =>
  parsePrefix(range)!,
);
/** Translated IPv4 networks (4via6) are located here; these are allowed. */
const VIA6 = parsePrefix("fd7a:115c:a1e0:b1a::/64")!;

const isTagged = (selector: string) =>
  selector.startsWith("tag:") || selector === "autogroup:tagged";
const list = <T>(value: T[] | undefined): T[] =>
  Array.isArray(value) ? value.filter(Boolean) : [];

/** A way can only be prescribed to the internet and to other networks. */
export function allowsVia(policy: Policy, target: string): boolean {
  if (target === "autogroup:internet") return true;
  const prefix = parsePrefix(String(policy.hosts?.[target] ?? target));
  return (
    prefix !== null &&
    (contains(VIA6, prefix) ||
      !TAILSCALE.some((range) => contains(range, prefix)))
  );
}

/**
 * Rules that 0.29 still accepts but that keep 0.30 from starting. After the
 * update they are no longer reachable through the API, hence the warning
 * beforehand.
 */
export function rejectedBy30(policy: Policy, { t }: I18n): string[] {
  const found: string[] = [];

  for (const { action, src, dst } of list(policy.ssh)) {
    if (strings(dst).includes("autogroup:member"))
      found.push(t("outdatedRules.sshMember"));
    if (action === "check" && strings(src).some(isTagged))
      found.push(t("outdatedRules.sshCheckTag"));
  }

  for (const { ip, via, dst } of list(policy.grants)) {
    for (const entry of strings(ip).filter((e) => e.includes(",")))
      found.push(t("outdatedRules.grantPorts", { entry }));
    if (!strings(via).length) continue;
    for (const target of strings(dst))
      if (!allowsVia(policy, target))
        found.push(t("outdatedRules.grantVia", { target }));
  }

  for (const [kind, lists] of [
    ["groups", policy.groups],
    ["tagOwners", policy.tagOwners],
  ] as const)
    for (const [name, members] of Object.entries(lists ?? {}))
      for (const member of strings(members))
        if (member.startsWith("user:*@"))
          found.push(t("outdatedRules.wildcard", { kind, member, name }));

  for (const route of Object.keys(policy.autoApprovers?.routes ?? {})) {
    const prefix = parsePrefix(route);
    if (prefix?.bits.slice(prefix.length).includes("1"))
      found.push(t("outdatedRules.routeStart", { route }));
  }

  return [...new Set(found)];
}
