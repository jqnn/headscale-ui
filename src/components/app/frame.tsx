import { basePath } from "~/lib/base-path";
import { cn } from "~/lib/utils";
import { Button } from "~/components/ui/button";
import { PublicFooter } from "./footer";
import { Outlet } from "./outlet";

/** Centered card for pages outside the navigation. `data-wide` widens it. */
export function Frame({ children }: { children: React.ReactNode }) {
  return (
    <main className="bg-sidebar grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-md has-data-wide:max-w-xl">
        <div className="mb-6 flex items-center gap-3 px-1">
          <Mark className="size-9" />
          <span className="text-xl font-bold tracking-tight">Headscale</span>
        </div>
        <div className="bg-card rounded-2xl border p-6 sm:p-8">
          <Outlet>{children}</Outlet>
        </div>
        <PublicFooter />
      </div>
    </main>
  );
}

/** What went wrong and how to go on. */
export function Message({
  title,
  children,
  actions,
}: {
  title: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <div className="text-muted-foreground mt-1.5 max-w-[60ch] space-y-1.5">
        {children}
      </div>
      {actions && <div className="mt-6 flex flex-wrap gap-2">{actions}</div>}
    </>
  );
}

/**
 * Leads to the page that fits the account, or to signing in. A plain link, so
 * that it starts afresh even if the current page is the one that failed.
 */
export function HomeLink({
  children,
  variant,
}: {
  children: React.ReactNode;
  variant?: "outline";
}) {
  return (
    <Button asChild variant={variant}>
      <a href={basePath || "/"}>{children}</a>
    </Button>
  );
}

export function Mark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cn("size-7", className)}>
      <rect width="64" height="64" rx="15" className="fill-primary" />
      <path
        d="M19 19v26M45 19v26M19 32h26"
        className="stroke-primary-foreground"
        strokeWidth="4.5"
        fill="none"
      />
      <g className="fill-primary-foreground">
        <circle cx="19" cy="19" r="6" />
        <circle cx="19" cy="45" r="6" />
        <circle cx="45" cy="19" r="6" />
        <circle cx="45" cy="45" r="6" />
      </g>
    </svg>
  );
}
