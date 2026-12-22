"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";

import { date, plain } from "~/lib/format";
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
      title: "Dein Netz",
      items: [
        [
          "/einstellungen/anmeldung",
          "Anmeldung über Identity Provider",
          issuer
            ? `An, über ${host(issuer)}`
            : "Aus. Geräte fügst du von Hand hinzu.",
        ],
        [
          "/einstellungen/geraete",
          "Geräteverhalten",
          /^0[a-z]*$/.test(expiry)
            ? "Geräte bleiben dauerhaft angemeldet"
            : `Neue Geräte melden sich nach ${expiry} neu an`,
        ],
        [
          "/einstellungen/schluessel",
          "Schlüssel",
          "Für den Beitritt ohne Rückfrage und für andere Programme",
        ],
      ],
    },
    {
      title: "Headscale",
      items: [
        [
          "/einstellungen/server",
          "Server und HTTPS",
          host(get("server_url")) || "Adresse und Zertifikat",
        ],
        [
          "/einstellungen/relays",
          "Relays",
          get("derp.server.enabled")
            ? "Eigenes Relay ist an"
            : "Nur fremde Relays",
        ],
        [
          "/einstellungen/adressen",
          "Adressbereiche",
          [get("prefixes.v4"), get("prefixes.v6")]
            .filter(Boolean)
            .join(" und ") || "IPv4 und IPv6",
        ],
        [
          "/einstellungen/system",
          "System",
          status?.online
            ? `Headscale ${status.version.replace(/^v/, "")} läuft`
            : "Datenbank, Protokoll und Neustart",
        ],
        [
          "/einstellungen/datei",
          "config.yaml bearbeiten",
          problems
            ? `${problems === 1 ? "Ein Fehler" : `${problems} Fehler`} in der Datei`
            : "Alle Einstellungen als Text",
        ],
      ],
    },
    {
      title: "Diese Oberfläche",
      items: [
        [
          "/einstellungen/zugang",
          "Zugang",
          status?.online && status.keyExpiry
            ? `Konten und Passwörter. API-Schlüssel gilt bis ${date(status.keyExpiry)}.`
            : "Konten, Passwörter und Verbindung zu Headscale",
        ],
        [
          "/einstellungen/verlauf",
          "Verlauf",
          "Wer was geändert hat, und frühere Stände",
        ],
      ],
    },
  ];
  const adminOnly = ["schluessel", "datei", "verlauf"];

  return (
    <Page>
      <PageHeader title="Einstellungen" />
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
