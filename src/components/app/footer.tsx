"use client";

import { createContext, useContext } from "react";

import { useI18n } from "~/i18n";
import { releaseUrl, REPO, reportUrl } from "~/lib/project";
import { cn } from "~/lib/utils";
import { api } from "~/trpc/react";
import { useCan } from "./viewer";

const Version = createContext("");

/** Only for layouts behind the sign-in, see PublicFooter. */
export function VersionProvider({
  version,
  children,
}: {
  version: string;
  children: React.ReactNode;
}) {
  return <Version value={version}>{children}</Version>;
}

/** Below every page for people who are signed in. */
export function Footer() {
  const { t } = useI18n();
  const can = useCan();
  const version = useContext(Version);
  const status = api.status.get.useQuery().data;
  const headscale = status?.online
    ? status.version.replace(/^v/, "")
    : undefined;
  return (
    <footer
      className={cn(
        ROW,
        "mt-12 justify-between border-t pt-4 max-sm:flex-col max-sm:items-start",
      )}
    >
      <p className={ROW}>
        <External href={releaseUrl(version)}>headscale-ui {version}</External>
        {headscale && <span>Headscale {headscale}</span>}
      </p>
      <div className={ROW}>
        {/* Members have an admin for this. */}
        {can("read") && (
          <>
            <External href={`${REPO}#readme`}>{t("footer.help")}</External>
            <External href={reportUrl(version, headscale)}>
              {t("footer.report")}
            </External>
          </>
        )}
        <External href={REPO}>GitHub</External>
      </div>
    </footer>
  );
}

/** Without the version, which is nobody's business before signing in. */
export function PublicFooter() {
  const { t } = useI18n();
  return (
    <footer className={cn(ROW, "mt-6 justify-center")}>
      <External href={`${REPO}#readme`}>{t("footer.help")}</External>
      <External href={REPO}>GitHub</External>
    </footer>
  );
}

const ROW =
  "text-muted-foreground flex flex-wrap items-center gap-x-5 gap-y-1 text-sm";

/** Sends no referrer, as that would reveal the address of this interface. */
function External({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="hover:text-foreground rounded-sm underline-offset-4 hover:underline"
    >
      {children}
    </a>
  );
}
