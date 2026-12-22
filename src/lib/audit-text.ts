import type { I18n } from "~/i18n";
import { labelOf } from "~/lib/config/text";
import type { Generation } from "~/lib/headscale-types";

/**
 * What was changed in config.yaml. The database only holds keys, so that the
 * history is readable in every language.
 */
export type Summary = {
  /** Version the file was converted for. Formerly just `true`: 0.30. */
  upgraded?: Generation | true;
  /** Entire file edited by hand. */
  manual?: boolean;
  changes?: string[];
  /** Stored summary of the change that was reverted. */
  restored?: string;
};

export const writeSummary = (summary: Summary) => JSON.stringify(summary);

export function summaryText(stored: string, i18n: I18n): string {
  // Entries from before the translation are finished German sentences.
  if (!stored.startsWith("{")) return stored;
  const { t } = i18n;
  const { upgraded, manual, changes, restored } = JSON.parse(stored) as Summary;
  if (restored !== undefined)
    return t("audit.summary.restored", {
      summary: summaryText(restored, i18n),
    });
  return [
    upgraded &&
      t("audit.summary.upgraded", {
        version: upgraded === true ? "0.30" : upgraded,
      }),
    manual && t("audit.summary.manual"),
    ...(changes ?? []).map((key) =>
      key === "oidc" ? t("audit.summary.oidcRemoved") : labelOf(key, i18n),
    ),
  ]
    .filter(Boolean)
    .join(", ");
}

/** Type of a key, followed by how it used to be stored in the database. */
const KEY_KINDS = {
  join: "keys.joinOne",
  api: "keys.apiOne",
  oauth: "keys.oauthOne",
  Beitrittsschlüssel: "keys.joinOne",
  "API-Schlüssel": "keys.apiOne",
  "OAuth-Client": "keys.oauthOne",
} as const;

/** What caused an account to be created automatically. */
const HOW: Record<string, string> = { proxy: "Proxy", jwt: "JWT" };

type Event = { action: string; target: string | null; detail: string | null };

/** What someone did, as a continuation of the name. */
export function auditText(event: Event, i18n: I18n): string {
  const { t, date, lookup } = i18n;
  const target = event.target ?? "";
  const detail = event.detail ?? "";
  const keyKind = () => lookup(KEY_KINDS[target as keyof typeof KEY_KINDS]);
  switch (event.action) {
    case "login":
      return t("audit.login");
    case "account.join":
      return t("audit.accountJoin", { how: HOW[detail] ?? detail });
    case "account.owner":
      return t("audit.accountOwner", { target });
    case "account.create":
      return t("audit.accountCreate", { target });
    case "account.delete":
      return t("audit.accountDelete", { target });
    case "account.password":
      return t("audit.accountPassword");
    case "account.update":
      return t("audit.accountUpdate", { target });
    case "config.apply":
      return t(
        detail === "applied" || detail === "saved"
          ? "audit.configApply"
          : "audit.configFailed",
        { target: summaryText(target, i18n) },
      );
    case "dns.records":
      return t("audit.dnsRecords", { n: parseInt(detail) || 0 });
    case "headscale.connect":
      return t("audit.connect", { target });
    case "headscale.restart":
      return detail ? t("audit.restartFailed", { detail }) : t("audit.restart");
    case "key.create": {
      const kind = keyKind() ?? target;
      return t("audit.keyCreate", {
        kind: detail ? `${kind} (${detail})` : kind,
      });
    }
    case "key.renew":
      return t("audit.keyRenew");
    case "key.revoke":
      return t("audit.keyRevoke", { kind: keyKind() ?? target });
    case "node.approve":
      return t("audit.nodeApprove", { target });
    case "node.delete":
    case "user.delete":
      return t("audit.nodeDelete", { target });
    case "node.expiry":
      // "nie" was stored here before the translation.
      return detail === "never" || detail === "nie"
        ? t("audit.nodeExpiryOff", { target })
        : t("audit.nodeExpiry", { target, date: date(detail) });
    case "node.logout":
      return t("audit.nodeLogout", { target });
    case "node.register":
      return t("audit.nodeRegister", { target, detail });
    case "node.rename":
    case "user.rename":
      return t("audit.rename", { target, detail });
    case "node.routes":
      return detail && detail !== "keine"
        ? t("audit.nodeRoutes", { target, detail })
        : t("audit.nodeRoutesNone", { target });
    case "node.tags":
      return t("audit.nodeTags", {
        target,
        tags: detail.replace(/tag:/g, ""),
      });
    case "node.update":
      return t("audit.nodeUpdate", { target });
    case "policy.move":
      return t("audit.policyMove");
    case "policy.save":
      return t("audit.policySave");
    case "sso.save":
      return detail === "on" || detail === "an"
        ? t("audit.ssoOn")
        : t("audit.ssoOff");
    case "user.create":
      return t("audit.userCreate", { target });
    default:
      return [event.action, target, detail].filter(Boolean).join(" ");
  }
}
