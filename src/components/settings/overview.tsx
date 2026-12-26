"use client";

import { ChevronRight, CircleAlert } from "lucide-react";
import Link from "next/link";

import { useI18n } from "~/i18n";
import { plain } from "~/lib/format";
import { api } from "~/trpc/react";
import { mayOpen } from "../app/nav";
import { Page, PageHeader } from "../app/page";
import { useCan } from "../app/viewer";
import { useDraft } from "../config/draft";

const host = (url: unknown) => {
  try {
    return new URL(String(url)).host;
  } catch {
    return "";
  }
};

type Item = [href: string, title: string, text: React.ReactNode];

export function SettingsOverview() {
  const { t, date, listing } = useI18n();
  const draft = useDraft();
  const can = useCan();
  const status = api.status.get.useQuery().data;
  // Until config.yaml has been read, the rows only say what they are about.
  const ready = !!draft.state?.file;
  const get = (key: string) => (ready ? draft.get<unknown>(key) : undefined);
  const issuer = get("oidc.issuer");
  const expiry = plain(get("node.expiry") ?? "0");
  const problems = draft.state?.file?.problems.length ?? 0;

  const groups: { title: string; items: Item[] }[] = [
    {
      title: t("settings.network"),
      items: [
        [
          "/settings/oidc",
          t("nav.oidc"),
          !ready
            ? t("settings.oidcText")
            : issuer
              ? host(issuer)
                ? t("settings.oidcOn", { issuer: host(issuer) })
                : t("settings.oidcOnPlain")
              : t("settings.oidcOff"),
        ],
        [
          "/settings/devices",
          t("nav.deviceSettings"),
          !ready
            ? t("sections.devices.text")
            : /^0[a-z]*$/.test(expiry)
              ? t("settings.noExpiry")
              : t("settings.expiry", { expiry }),
        ],
        ["/settings/keys", t("nav.keys"), t("settings.keysText")],
      ],
    },
    {
      title: "Headscale",
      items: [
        [
          "/settings/server",
          t("nav.server"),
          host(get("server_url")) || t("settings.serverText"),
        ],
        [
          "/settings/relays",
          t("nav.relays"),
          !ready
            ? t("settings.relaysText")
            : get("derp.server.enabled")
              ? t("settings.relayOwn")
              : t("settings.relayOthers"),
        ],
        [
          "/settings/addresses",
          t("nav.addresses"),
          listing(
            [plain(get("prefixes.v4")), plain(get("prefixes.v6"))].filter(
              Boolean,
            ),
          ) || t("settings.addressesText"),
        ],
        [
          "/settings/system",
          t("nav.system"),
          status?.online
            ? t("system.running", { version: status.version.replace(/^v/, "") })
            : t("settings.systemText"),
        ],
        // Without a way to read the log, the row would lead nowhere.
        ...(status?.hasLog === false
          ? []
          : [["/settings/log", t("nav.log"), t("settings.logText")] as Item]),
        [
          "/settings/file",
          t("nav.file"),
          problems ? (
            <span className="text-destructive flex items-start gap-1.5">
              <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
              {t("settings.fileErrors", { n: problems })}
            </span>
          ) : (
            t("settings.fileText")
          ),
        ],
        ["/settings/backup", t("nav.backup"), t("settings.backupText")],
      ],
    },
    {
      title: t("keys.thisUi"),
      items: [
        [
          "/settings/accounts",
          t("accounts.title"),
          status?.online && status.keyExpiry
            ? t("settings.accountsKey", { date: date(status.keyExpiry) })
            : t("settings.accountsText"),
        ],
        [
          "/settings/notifications",
          t("nav.notifications"),
          t("settings.notificationsText"),
        ],
        ["/settings/history", t("nav.history"), t("settings.historyText")],
      ],
    },
  ];

  return (
    <Page>
      <PageHeader title={t("nav.settings")} />
      <div className="space-y-8">
        {groups.map((group) => (
          <section key={group.title}>
            <h2 className="mb-2 text-[1.0625rem] font-semibold">
              {group.title}
            </h2>
            <ul className="divide-y rounded-xl border">
              {group.items
                .filter(([href]) => mayOpen(href, can))
                .map(([href, title, text]) => (
                  <li key={href}>
                    <Link
                      href={href}
                      prefetch
                      className="hover:bg-muted flex items-center gap-4 px-5 py-3.5 first:rounded-t-xl last:rounded-b-xl"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{title}</span>
                        <span className="text-muted-foreground block text-sm wrap-anywhere">
                          {text}
                        </span>
                      </span>
                      <ChevronRight className="text-muted-foreground size-4 shrink-0" />
                    </Link>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </Page>
  );
}
