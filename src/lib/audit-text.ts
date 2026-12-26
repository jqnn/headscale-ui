import type { I18n } from "~/i18n";
import { labelOf } from "~/lib/config/text";
import type { Generation } from "~/lib/headscale-types";
import { policyChangeText } from "~/lib/policy/changes";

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

/** Stands for this interface when it does something on its own. */
export const ITSELF = "*";
export const actorName = (actor: string, { t }: I18n) =>
  actor === ITSELF ? t("audit.itself") : actor;

/** What belongs together when looking for an action, by how it starts. */
export const AREAS = {
  devices: ["node."],
  people: ["user.", "invite."],
  access: ["policy.", "ssh."],
  settings: ["config.", "dns.", "headscale.", "backup.", "notifications."],
  keys: ["key."],
  accounts: ["login", "account.", "sso."],
} as const;
export type Area = keyof typeof AREAS;
export const isArea = (value: unknown): value is Area =>
  Object.keys(AREAS).some((area) => area === value);

/** What caused an account to be created automatically. */
const HOW: Record<string, string> = { proxy: "Proxy", jwt: "JWT" };

export type Event = {
  action: string;
  target: string | null;
  detail: string | null;
};

/** What someone did, as a continuation of the name. */
export function auditText(event: Event, i18n: I18n): string {
  const { t, date, dateTime, lookup } = i18n;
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
    case "account.factorOn":
      return t("audit.factorOn");
    case "account.factorOff":
      return t("audit.factorOff");
    case "account.factorReset":
      return t("audit.factorReset", { target });
    case "account.update":
      return t("audit.accountUpdate", { target });
    case "backup.create":
      return t("audit.backupCreate");
    case "backup.delete":
      return t("audit.backupDelete", { date: dateTime(target) });
    case "backup.download":
      return t("audit.backupDownload", { date: dateTime(target) });
    case "backup.nightly":
      return t("audit.backupNightly", { on: String(detail === "on") });
    case "backup.restore":
      return t(
        detail === "restored"
          ? "audit.backupRestore"
          : "audit.backupRestoreFailed",
        { date: dateTime(target) },
      );
    case "backup.upload":
      return t("audit.backupUpload", { date: dateTime(target) });
    case "config.apply":
      return t(
        detail === "applied" || detail === "saved"
          ? "audit.configApply"
          : "audit.configFailed",
        { target: summaryText(target, i18n) },
      );
    case "config.create":
      return t("audit.configCreate", { target });
    case "dns.records":
      return t("audit.dnsRecords", { n: parseInt(detail) || 0 });
    case "headscale.connect":
      return t("audit.connect", { target });
    case "headscale.restart":
      return detail ? t("audit.restartFailed", { detail }) : t("audit.restart");
    case "invite.create":
      return t("audit.inviteCreate", { target, n: parseInt(detail) || 0 });
    case "invite.join":
      return t("audit.inviteJoin", { known: String(!!target), target, detail });
    case "invite.revoke":
      return t("audit.inviteRevoke", { target });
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
    case "node.address":
      return t("audit.nodeAddress", { target, detail });
    case "node.approve":
      return t("audit.nodeApprove", { target });
    case "node.block":
      return t("audit.nodeBlock", { target });
    case "node.unblock":
      return t("audit.nodeUnblock", { target });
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
    case "notifications.save":
      return t("audit.notifications");
    case "policy.move":
      return t("audit.policyMove");
    case "policy.save":
      return detail
        ? t("audit.policySaved", { change: policyChangeText(detail, i18n) })
        : t("audit.policySave");
    case "ssh.approve":
    case "ssh.reject":
      // Up to 0.29 Headscale does not say which devices it is about.
      return t(
        event.action === "ssh.approve" ? "audit.sshApprove" : "audit.sshReject",
        { known: String(!!target), source: target, destination: detail },
      );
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
