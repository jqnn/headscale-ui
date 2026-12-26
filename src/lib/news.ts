import type { I18n } from "~/i18n";
import type { Issue } from "~/lib/attention";

/** What someone can be told about while they are not looking. */
export const NEWS_KINDS = [
  "approve",
  "expiry",
  "down",
  "version",
  "access",
] as const;
export type NewsKind = (typeof NEWS_KINDS)[number];

export type News = {
  /** Stays the same for as long as it is about the same thing. */
  id: string;
  kind: NewsKind;
  text: string;
  /** A page of this interface or a complete address. */
  link?: string;
  /** Has happened, and does not go away by being dealt with. */
  once?: boolean;
};

export function newsOf(issue: Issue, { t, listing, ago }: I18n): News {
  if (issue.kind === "key")
    return {
      id: issue.id,
      kind: "expiry",
      text: t("attention.keyExpires", { when: ago(issue.expiry) }),
    };
  if (issue.kind === "warning")
    return {
      id: issue.id,
      kind: "down",
      text: issue.message,
      link: "/settings/system",
    };
  const { node } = issue;
  const name = () => node.name;
  const link = `/devices?device=${node.id}`;
  switch (issue.kind) {
    case "approve":
      return {
        id: issue.id,
        kind: "approve",
        text: t.markup("attention.wantsIn", { name }),
        link,
      };
    case "routes":
      return {
        id: issue.id,
        kind: "approve",
        text: t.markup("attention.wantsShare", {
          name,
          n: issue.routes.length,
          routes: listing(issue.routes),
        }),
        link,
      };
    case "exit":
      return {
        id: issue.id,
        kind: "approve",
        text: t.markup("attention.wantsExit", { name }),
        link,
      };
    case "expiry":
      return {
        // First that it is about to happen, and then that it has.
        id: node.expired ? `${issue.id}/expired` : issue.id,
        kind: "expiry",
        text: node.expired
          ? t.markup("attention.expired", { name })
          : t.markup("attention.expires", { name, when: ago(issue.expiry) }),
        link,
      };
  }
}

export type Reported = {
  /** What people have been told, or will be as soon as it gets through. */
  sent: string[];
  waiting: News[];
};

/** Adds what is new, and forgets what has been dealt with. */
export function report(
  { sent, waiting }: Reported,
  /** Everything that is the case right now. */
  current: News[],
  /** Whether nobody can say if this is still the case. */
  unknown: (id: string) => boolean = () => false,
): Reported {
  const ids = new Set(current.map((news) => news.id));
  const still = (id: string) => ids.has(id) || unknown(id);
  const known = new Set(sent);
  const fresh = current.filter((news) => !known.has(news.id));
  return {
    sent: [
      ...sent.filter(still),
      ...fresh.filter((news) => !news.once).map((news) => news.id),
    ],
    waiting: [
      ...waiting.filter((news) => news.once === true || still(news.id)),
      ...fresh,
    ],
  };
}
