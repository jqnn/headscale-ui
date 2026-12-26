import "server-only";

import type { I18n } from "~/i18n";
import { getI18n } from "~/i18n/server";
import { ITSELF } from "~/lib/audit-text";
import type { HsUser } from "~/lib/headscale-types";
import type { News } from "~/lib/news";
import { selectorText } from "~/lib/policy/describe";
import {
  listRules,
  parsePolicy,
  removeEnded,
  strings,
  type Policy,
} from "~/lib/policy/model";
import { readState } from "~/server/config/service";
import { headscale } from "~/server/headscale";
import { log } from "~/server/log";
import { policyMode, savePolicy } from "~/server/policy";

/** Removes the rules whose time is up. */
export async function endAccess(): Promise<News[]> {
  const client = await headscale();
  const { text, mode } = await client.policy();
  const { text: next, ended } = removeEnded(text, Date.now());
  if (!ended.length || policyMode(mode, await readState()) === "file")
    return [];
  const i18n = await getI18n();
  try {
    await savePolicy(next, { actor: ITSELF, previous: text, why: "expired" });
  } catch (error) {
    log.error("access", "could not end temporary access", { error });
    return [
      {
        id: "access/stuck",
        kind: "access",
        text: i18n.t("notify.accessStuck", {
          reason: (error as Error).message,
        }),
        link: "/access",
      },
    ];
  }
  // Only for the names, and the rules are gone in any case.
  const users = await client.users().catch(() => []);
  const { policy } = parsePolicy(text);
  return ended.map((id) => ({
    id: `access/ended/${id}/${Date.now()}`,
    kind: "access",
    text: sentence(policy, id, users, i18n),
    link: "/access",
    once: true,
  }));
}

function sentence(policy: Policy, id: string, users: HsUser[], i18n: I18n) {
  const [kind, index] = id.split("/");
  const ssh = policy.ssh?.[Number(index)];
  const rule = listRules(policy).find((r) => r.id === id);
  const [src, dst] =
    kind === "ssh"
      ? [strings(ssh?.src), strings(ssh?.dst)]
      : [rule?.src ?? [], rule?.dst.map((d) => d.target) ?? []];
  const names = (selectors: string[], side: "src" | "dst") =>
    [...new Set(selectors)]
      .map((selector) => selectorText(selector, users, side, i18n))
      .join(", ");
  return i18n.t(kind === "ssh" ? "notify.sshEnded" : "notify.accessEnded", {
    src: names(src, "src"),
    dst: names(dst, "dst"),
  });
}
