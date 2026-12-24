"use client";

import {
  Laptop,
  LogOut,
  Monitor,
  Moon,
  Search,
  Sun,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { useIssues } from "~/hooks/use-issues";
import { explainFailure } from "~/lib/failure";
import { roleCan } from "~/lib/roles";
import { cn } from "~/lib/utils";
import type { Viewer } from "~/server/auth/session";
import { api } from "~/trpc/react";
import { DraftBar } from "../config/apply";
import { DraftProvider, useDraft } from "../config/draft";
import { UpgradeNotice, UpgradeQuestion } from "../config/upgrade";
import { Avatar } from "./avatar";
import { Failure } from "./failure";
import { Mark } from "./frame";
import { NAV } from "./nav";
import { Notice } from "./page";
import { Outlet } from "./outlet";
import { Palette } from "./palette";
import { ViewerProvider } from "./viewer";

export function Shell({
  viewer,
  children,
}: {
  viewer: Viewer;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  const path = usePathname();
  const [searching, setSearching] = useState(false);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey))
        return;
      event.preventDefault();
      setSearching((open) => !open);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const active = (href: string) => path === href || path.startsWith(`${href}/`);

  return (
    <ViewerProvider value={viewer}>
      <DraftProvider>
        <a
          href="#content"
          className="bg-primary text-primary-foreground sr-only z-50 rounded-lg px-4 py-2 focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          {t("app.skip")}
        </a>
        <div className="flex min-h-dvh flex-col md:pl-53">
          <nav
            aria-label={t("app.mainNav")}
            className="bg-sidebar text-sidebar-foreground fixed inset-y-0 left-0 z-30 hidden w-53 flex-col px-3.5 py-5 md:flex"
          >
            <Link
              href="/devices"
              className="mb-5 flex items-center gap-2.5 rounded-lg px-2.5"
            >
              <Mark />
              <span className="text-foreground text-[1.0625rem] font-bold tracking-tight">
                Headscale
              </span>
            </Link>
            <button
              type="button"
              onClick={() => setSearching(true)}
              className="text-muted-foreground bg-background mb-4 flex h-9.5 items-center gap-2.5 rounded-[9px] border px-2.5 text-left"
            >
              <Search className="size-4" />
              {t("common.search")}
              <kbd className="ml-auto font-sans text-xs">
                {t("app.shortcut")}
              </kbd>
            </button>
            <ul className="space-y-0.5">
              {NAV.map(({ href, label, icon: Icon }) => (
                <li key={href}>
                  <Link
                    href={href}
                    prefetch
                    aria-current={active(href) ? "page" : undefined}
                    className={cn(
                      "flex h-10 items-center gap-3 rounded-[9px] px-2.5 font-medium",
                      active(href)
                        ? "bg-sidebar-accent text-sidebar-accent-foreground [&_svg]:text-primary ring-sidebar-border ring-1"
                        : "hover:text-foreground",
                    )}
                  >
                    <Icon className="size-[1.125rem]" strokeWidth={1.9} />
                    {t(label)}
                    <Alert href={href} className="ml-auto" />
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-auto">
              <AccountMenu viewer={viewer} />
            </div>
          </nav>

          <header className="bg-background/95 sticky top-0 z-30 flex h-14 items-center gap-2 border-b px-4 md:hidden">
            <Mark />
            <span className="font-bold tracking-tight">Headscale</span>
            <Button
              variant="ghost"
              size="icon"
              className="ml-auto"
              aria-label={t("common.search")}
              onClick={() => setSearching(true)}
            >
              <Search />
            </Button>
            <AccountMenu viewer={viewer} compact />
          </header>

          <main
            id="content"
            tabIndex={-1}
            className="flex min-w-0 flex-1 flex-col outline-none"
          >
            <Banner />
            <Outlet>{children}</Outlet>
          </main>

          <nav
            aria-label={t("app.mainNav")}
            className="bg-background fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t pb-[env(safe-area-inset-bottom)] md:hidden"
          >
            {NAV.map(({ href, label, icon: Icon, ...item }) => (
              <Link
                key={href}
                href={href}
                prefetch
                aria-current={active(href) ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium",
                  active(href) ? "text-primary" : "text-muted-foreground",
                )}
              >
                <span className="relative">
                  <Icon className="size-5" strokeWidth={1.9} />
                  <Alert
                    href={href}
                    className="ring-background absolute -top-2 left-3 ring-2"
                  />
                </span>
                {t("short" in item ? item.short : label)}
              </Link>
            ))}
          </nav>
        </div>
        <DraftBar />
        <Palette open={searching} onOpenChange={setSearching} />
      </DraftProvider>
    </ViewerProvider>
  );
}

/** Frame for members: a single page, so no navigation. */
export function MemberShell({
  viewer,
  children,
}: {
  viewer: Viewer;
  children: React.ReactNode;
}) {
  return (
    <ViewerProvider value={viewer}>
      <div className="flex min-h-dvh flex-col">
        <header className="flex h-16 items-center gap-2.5 border-b px-4 sm:px-8">
          <Mark />
          <span className="text-[1.0625rem] font-bold tracking-tight">
            Headscale
          </span>
          <div className="ml-auto">
            <AccountMenu viewer={viewer} compact />
          </div>
        </header>
        <main className="flex min-w-0 flex-1 flex-col">
          <Outlet>{children}</Outlet>
        </main>
      </div>
    </ViewerProvider>
  );
}

function AccountMenu({
  viewer,
  compact,
}: {
  viewer: Viewer;
  compact?: boolean;
}) {
  const { t } = useI18n();
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const logout = api.auth.logout.useMutation({
    onSuccess: ({ url }) => {
      if (url) return window.location.assign(url);
      router.push("/login");
      router.refresh();
    },
  });
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={
          compact
            ? t("app.accountOf", { username: viewer.username })
            : undefined
        }
        className="hover:bg-secondary flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-left font-medium max-md:w-auto max-md:px-1"
      >
        <Avatar name={viewer.name} src={viewer.picture} />
        {!compact && <span className="truncate">{viewer.name}</span>}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel className="wrap-anywhere">
          {viewer.username}
          <span className="block font-normal">
            {t(`roles.${viewer.role}.name`)}
          </span>
        </DropdownMenuLabel>
        {roleCan(viewer.role, "read") && (
          <>
            <DropdownMenuItem asChild>
              <Link href="/start">
                <Laptop />
                {t("start.title")}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link href="/settings/accounts">
                <UserRound />
                {t("app.accountPassword")}
              </Link>
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value={theme} onValueChange={setTheme}>
          <DropdownMenuRadioItem value="system">
            <Monitor />
            {t("app.themeSystem")}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="light">
            <Sun />
            {t("app.themeLight")}
          </DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="dark">
            <Moon />
            {t("app.themeDark")}
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        {viewer.canSignOut && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => logout.mutate()}>
              <LogOut />
              {t("app.signOut")}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Number at a menu entry: something there is waiting for a decision. */
function Alert({ href, className }: { href: string; className: string }) {
  return href === "/devices" ? (
    <DeviceAlert className={className} />
  ) : href === "/settings" ? (
    <SettingsAlert className={className} />
  ) : null;
}

function DeviceAlert({ className }: { className: string }) {
  const { t } = useI18n();
  const nodes = api.nodes.list.useQuery(undefined, {
    refetchInterval: 30_000,
  }).data;
  const n = useIssues(nodes).issues.length;
  return (
    <Count n={n} text={t("app.openIssues", { n })} className={className} />
  );
}

function SettingsAlert({ className }: { className: string }) {
  const { t } = useI18n();
  const n = useDraft().state?.file?.problems.length ?? 0;
  return (
    <Count n={n} text={t("settings.fileErrors", { n })} className={className} />
  );
}

function Count({
  n,
  text,
  className,
}: {
  n: number;
  text: string;
  className: string;
}) {
  if (!n) return null;
  return (
    <span
      title={text}
      className={cn(
        "bg-warning grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-xs font-semibold text-white tabular-nums dark:text-black",
        className,
      )}
    >
      <span aria-hidden>{n > 99 ? "99+" : n}</span>
      <span className="sr-only">{text}</span>
    </span>
  );
}

/** Problems that affect every page. */
function Banner() {
  const { data } = api.status.get.useQuery(undefined, {
    refetchInterval: 15_000,
  });
  const upgrade = data?.upgrade;
  return (
    <>
      <UpgradeNotice needed={upgrade === "needed"} />
      {upgrade !== "needed" && <Trouble />}
    </>
  );
}

function Trouble() {
  const i18n = useI18n();
  const { t } = i18n;
  const status = api.status.get.useQuery(undefined, {
    refetchInterval: 15_000,
  });
  const utils = api.useUtils();
  const confirm = api.config.confirmRestart.useMutation({
    onSuccess: () => utils.invalidate(),
  });
  const { data, error } = status;
  // What is on the page is then no longer up to date.
  if (error) {
    const { signIn, id } = explainFailure(error, i18n);
    return (
      <div className="px-4 pt-4 sm:px-8">
        <Failure
          title={
            signIn
              ? t("app.signedOut")
              : id
                ? t("failure.status")
                : t("app.disconnected")
          }
          error={error}
          onRetry={status.refetch}
        />
      </div>
    );
  }
  if (!data) return null;
  if (!data.online)
    return (
      <div className="px-4 pt-4 sm:px-8">
        <Notice
          tone="error"
          action={
            <Button asChild variant="outline">
              <Link href="/settings/system">{t("app.toSystem")}</Link>
            </Button>
          }
        >
          <p className="font-semibold">
            {t("app.offline", { answered: String(data.answered) })}
          </p>
          <p className="text-sm whitespace-pre-line">{data.problem}</p>
        </Notice>
        {data.upgrade === "maybe" && <UpgradeQuestion />}
      </div>
    );
  if (data.restartPending)
    return (
      <div className="px-4 pt-4 sm:px-8">
        <Notice
          tone="warning"
          action={
            <Button
              variant="outline"
              busy={confirm.isPending}
              onClick={() => confirm.mutate()}
            >
              {t("app.restarted")}
            </Button>
          }
        >
          <p className="font-semibold">{t("app.restartNeeded")}</p>
          <p className="text-sm">{t("app.restartNeededText")}</p>
        </Notice>
      </div>
    );
  return null;
}
