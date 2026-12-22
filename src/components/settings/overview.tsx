"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { useI18n } from "~/i18n";
import { plain } from "~/lib/format";
import { api } from "~/trpc/react";
import { Page, PageHeader } from "../app/page";
import { useDraft } from "../config/draft";

const host = (url: unknown) => {
  try {
    return new URL(String(url)).host;
  } catch {
    return "";
  }
};

export function SettingsOverview() {
  const { t, date, listing } = useI18n();
  const draft = useDraft();
  const status = api.status.get.useQuery().data;
  const ready = !!draft.state?.file;
  const get = (key: string) => (ready ? draft.get<unknown>(key) : undefined);
  const issuer = get("oidc.issuer");
  const expiry = plain(get("node.expiry") ?? "0");
  const problems = draft.state?.file?.problems.length ?? 0;

  const groups: {
    title: string;
    admin?: boolean;
    items: [string, string, string][];
  }[] = [
    {
      title: t("settings.network"),
      items: [
        [
          "/einstellungen/anmeldung",
          t("nav.oidc"),
          issuer
            ? t("settings.oidcOn", { issuer: host(issuer) })
            : t("settings.oidcOff"),
        ],
        [
          "/einstellungen/geraete",
          t("nav.deviceSettings"),
          /^0[a-z]*$/.test(expiry)
            ? t("settings.noExpiry")
            : t("settings.expiry", { expiry }),
        ],
        ["/einstellungen/schluessel", t("nav.keys"), t("settings.keysText")],
      ],
    },
    {
      title: "Headscale",
      items: [
        [
          "/einstellungen/server",
          t("nav.server"),
          host(get("server_url")) || t("settings.serverText"),
        ],
        [
          "/einstellungen/relays",
          t("nav.relays"),
          get("derp.server.enabled")
            ? t("settings.relayOwn")
            : t("settings.relayOthers"),
        ],
        [
          "/einstellungen/adressen",
          t("nav.addresses"),
          listing(
            [plain(get("prefixes.v4")), plain(get("prefixes.v6"))].filter(
              Boolean,
            ),
          ) || t("settings.addressesText"),
        ],
        [
          "/einstellungen/system",
          t("nav.system"),
          status?.online
            ? t("system.running", { version: status.version.replace(/^v/, "") })
            : t("settings.systemText"),
        ],
        [
          "/einstellungen/datei",
          t("nav.file"),
          problems
            ? t("settings.fileErrors", { n: problems })
            : t("settings.fileText"),
        ],
      ],
    },
    {
      title: t("keys.thisUi"),
      items: [
        [
          "/einstellungen/zugang",
          t("accounts.title"),
          status?.online && status.keyExpiry
            ? t("settings.accountsKey", { date: date(status.keyExpiry) })
            : t("settings.accountsText"),
        ],
        ["/einstellungen/verlauf", t("nav.history"), t("settings.historyText")],
      ],
    },
  ];
  const adminOnly = ["schluessel", "datei", "verlauf"];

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
                .filter(
                  ([href]) =>
                    draft.isAdmin || !adminOnly.some((p) => href.endsWith(p)),
                )
                .map(([href, title, text]) => (
                  <li key={href}>
                    <Link
                      href={href}
                      className="hover:bg-muted flex items-center gap-4 px-5 py-3.5 first:rounded-t-xl last:rounded-b-xl"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{title}</span>
                        <span className="text-muted-foreground block text-sm">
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
