import { ChevronLeft } from "lucide-react";
import Link from "next/link";

import { useI18n, type MessageKey } from "~/i18n";
import { cn } from "~/lib/utils";

export function Page({
  children,
  wide,
}: {
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div
      className={cn(
        "mx-auto w-full px-4 pt-6 pb-28 sm:px-8 md:pt-9",
        wide ? "max-w-6xl" : "max-w-[52rem]",
      )}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  back,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  back?: { href: string; label: MessageKey };
}) {
  const { text } = useI18n();
  return (
    <header className="mb-6">
      {back && (
        <Link
          href={back.href}
          className="text-muted-foreground hover:text-foreground mb-3 -ml-1 inline-flex items-center gap-1 rounded-md text-sm font-medium"
        >
          <ChevronLeft className="size-4" />
          {text(back.label)}
        </Link>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.02em]">
            {title}
          </h1>
          {description && (
            <p className="text-muted-foreground mt-1 max-w-[60ch]">
              {description}
            </p>
          )}
        </div>
        {actions && <div className="flex shrink-0 gap-2">{actions}</div>}
      </div>
    </header>
  );
}

/** Abschnitt mit Trennlinie; Überschrift links, Aktion rechts. */
export function Section({
  title,
  description,
  action,
  children,
  className,
}: {
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("border-t py-6", className)}>
      {(title ?? action) && (
        <div className="flex items-start justify-between gap-6">
          <div className="min-w-0">
            {title && (
              <h2 className="text-[1.0625rem] font-semibold">{title}</h2>
            )}
            {description && (
              <p className="text-muted-foreground max-w-[62ch]">
                {description}
              </p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      {children && (
        <div className={cn((title ?? action) && "mt-4")}>{children}</div>
      )}
    </section>
  );
}

/** Leerer Zustand, der sagt, was man als Nächstes tun kann. */
export function Empty({
  title,
  children,
  action,
}: {
  title: string;
  children?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="bg-muted flex flex-col items-start gap-3 rounded-xl px-6 py-7">
      <div>
        <p className="font-semibold">{title}</p>
        {children && (
          <p className="text-muted-foreground max-w-[60ch]">{children}</p>
        )}
      </div>
      {action}
    </div>
  );
}

export function Notice({
  children,
  action,
  tone = "highlight",
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
  tone?: "highlight" | "warning" | "error";
}) {
  return (
    <div
      role={tone === "error" ? "alert" : undefined}
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl px-5 py-3.5",
        tone === "highlight" && "bg-highlight",
        tone === "warning" && "bg-warning/12",
        tone === "error" && "bg-destructive/10",
      )}
    >
      <div className="min-w-0 flex-1 basis-64">{children}</div>
      {action}
    </div>
  );
}
