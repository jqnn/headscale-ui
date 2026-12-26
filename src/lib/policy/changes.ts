import type { I18n } from "~/i18n";
import { tagName } from "~/lib/nodes";
import { bansOf } from "./bans";
import { endingsOf, type RuleList } from "./endings";
import { parsePolicy, type Policy } from "./model";

type Counts = { added: number; removed: number; changed: number };

/**
 * What was changed in the access rules. The database only holds names and
 * numbers, so that the history is readable in every language.
 */
export type PolicyChange = {
  /** Why it happened, if it is not simply an edit. */
  why?: "restored" | "expired" | "synced" | "moved";
  rules?: Counts;
  ssh?: Counts;
  bans?: Counts;
  /** Names of what was added, removed or changed. */
  groups?: string[];
  tags?: string[];
  hosts?: string[];
  /** All other parts of the rules, by their name in the text. */
  sections?: string[];
};

/** The same content always gives the same text, whatever its order of keys. */
const canonical = (value: unknown): string =>
  JSON.stringify(value, (_, part: unknown) =>
    part && typeof part === "object" && !Array.isArray(part)
      ? Object.fromEntries(
          Object.entries(part).sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : part,
  ) ?? "";

function countChanges(before: unknown[], after: unknown[]): Counts | undefined {
  const left = new Map<string, number>();
  for (const item of before.map(canonical))
    left.set(item, (left.get(item) ?? 0) + 1);
  let added = 0;
  for (const item of after.map(canonical)) {
    const known = left.get(item) ?? 0;
    if (known) left.set(item, known - 1);
    else added++;
  }
  const removed = [...left.values()].reduce((sum, n) => sum + n, 0);
  // Rules have no names. One gone and one new is most likely one changed.
  const changed = Math.min(added, removed);
  return added || removed
    ? { added: added - changed, removed: removed - changed, changed }
    : undefined;
}

function changedKeys(before: unknown, after: unknown): string[] | undefined {
  const [a, b] = [before, after].map(
    (value) => new Map(Object.entries(value ?? {})),
  ) as [Map<string, unknown>, Map<string, unknown>];
  const keys = [...new Set([...a.keys(), ...b.keys()])].filter(
    (key) => canonical(a.get(key)) !== canonical(b.get(key)),
  );
  return keys.length ? keys : undefined;
}

/** The rules, and when they end: that is part of a rule for people. */
const rulesOf = (text: string, policy: Policy, kinds: RuleList[]) => {
  const endings = endingsOf(text);
  return kinds.flatMap((kind) => {
    const rules: unknown = policy[kind];
    return Array.isArray(rules)
      ? rules.map((rule: unknown, i) => [rule, endings.get(`${kind}/${i}`)])
      : [];
  });
};

export function comparePolicies(before: string, after: string): PolicyChange {
  const [a, b] = [parsePolicy(before).policy, parsePolicy(after).policy];
  const compareRules = (...kinds: RuleList[]) =>
    countChanges(rulesOf(before, a, kinds), rulesOf(after, b, kinds));
  const pick = ({
    acls: _acls,
    grants: _grants,
    ssh: _ssh,
    groups: _groups,
    tagOwners: _tags,
    hosts: _hosts,
    ...rest
  }: typeof a) => rest;
  return {
    rules: compareRules("acls", "grants"),
    ssh: compareRules("ssh"),
    bans: countChanges(bansOf(before), bansOf(after)),
    groups: changedKeys(a.groups, b.groups),
    tags: changedKeys(a.tagOwners, b.tagOwners),
    hosts: changedKeys(a.hosts, b.hosts),
    sections: changedKeys(pick(a), pick(b)),
  };
}

/** e.g. "1 rule added, group family changed" */
export function policyChangeText(stored: string, i18n: I18n): string {
  const { t } = i18n;
  const change = JSON.parse(stored) as PolicyChange;
  const counted = (kind: "rules" | "ssh" | "bans") =>
    (["added", "removed", "changed"] as const).map((what) => {
      const n = change[kind]?.[what];
      return n && t(`policyChange.${kind}.${what}`, { n });
    });
  const named = (kind: "groups" | "tags" | "hosts", names: string[]) =>
    names.length > 0 &&
    t(`policyChange.${kind}`, { n: names.length, names: i18n.listing(names) });
  const parts = [
    ...counted("rules"),
    ...counted("ssh"),
    ...counted("bans"),
    named(
      "groups",
      (change.groups ?? []).map((name) => name.replace(/^group:/, "")),
    ),
    named("tags", (change.tags ?? []).map(tagName)),
    named("hosts", change.hosts ?? []),
    ...(change.sections ?? []).map((name) =>
      name === "autoApprovers"
        ? t("policyChange.autoApprovers")
        : t("policyChange.section", { name }),
    ),
  ].filter(Boolean);
  const text = parts.join(", ") || t("policyChange.layout");
  return change.why
    ? t("policyChange.why", { why: t(`policyChange.${change.why}`), text })
    : text;
}
