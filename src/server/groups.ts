import "server-only";

import { getI18n } from "~/i18n/server";
import { ITSELF } from "~/lib/audit-text";
import type { News } from "~/lib/news";
import { followSources, sourcesOf, type Known } from "~/lib/policy/sources";
import { linkedPerson, matchPerson } from "~/server/auth/person";
import { readState } from "~/server/config/service";
import { db } from "~/server/db";
import { headscale, type HeadscaleClient } from "~/server/headscale";
import { log } from "~/server/log";
import { policyMode, savePolicy } from "~/server/policy";

/** People who signed in here, with their groups at the identity provider. */
export async function knownPeople(client: HeadscaleClient): Promise<Known[]> {
  const [accounts, users] = await Promise.all([
    db.account.findMany({ where: { groups: { not: null } } }),
    client.users(),
  ]);
  return accounts.flatMap((account) => {
    const user = linkedPerson(account, users) ?? matchPerson(account, users);
    return user
      ? [{ user, groups: JSON.parse(account.groups!) as string[] }]
      : [];
  });
}

/**
 * Lets the groups in the rules follow those at the identity provider, as far as
 * people have signed in here and it has named their groups.
 */
export async function syncGroups(): Promise<News[]> {
  const client = await headscale();
  const { text, mode } = await client.policy();
  if (!sourcesOf(text).size) return [];
  if (policyMode(mode, await readState()) === "file") return [];
  const next = followSources(text, await knownPeople(client));
  if (next === text) return [];
  try {
    await savePolicy(next, { actor: ITSELF, previous: text, why: "synced" });
    return [];
  } catch (error) {
    log.error("access", "could not take over groups", { error });
    const { t } = await getI18n();
    return [
      {
        id: "access/groups",
        kind: "access",
        text: t("notify.groupsStuck", { reason: (error as Error).message }),
        link: "/access?view=groups",
      },
    ];
  }
}
