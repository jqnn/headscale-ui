"use client";

import { CircleAlert } from "lucide-react";
import { useState } from "react";

import { useI18n } from "~/i18n";
import { useSettled } from "~/hooks/use-settled";
import type { Problem } from "~/lib/failure";
import { cn } from "~/lib/utils";
import { Failure, RetryButton } from "./failure";

/** The part of a query that decides what is shown. */
export type Loadable<T> = {
  data: T | undefined;
  error: Problem | null;
  dataUpdatedAt: number;
  refetch: () => Promise<unknown>;
};

/**
 * While a failed query asks again, it forgets its error. Here the error stays
 * until there is an answer, so that the box does not jump back and forth.
 */
function useLasting<T>({ data, error }: Loadable<T>): Problem | null {
  const [last, setLast] = useState(error);
  if (error && error !== last) setLast(error);
  if (!error && last && data !== undefined) setLast(null);
  return error ?? (data === undefined ? last : null);
}

/**
 * The box that holds loaded data, in all its states. Only this box changes;
 * headings and buttons around it are already known and stay where they are.
 *
 * `undefined` means "not known yet". An empty list is an answer of its own, and
 * what to say about it is up to `children`.
 */
export function Loaded<T>({
  query,
  loading,
  failed,
  skeleton,
  children,
}: {
  query: Loadable<T>;
  /** For screen readers, for example "Loading devices". */
  loading: string;
  /** What is missing, for example "The devices could not be loaded". */
  failed: string;
  /** Has the shape of the real content, so that nothing jumps later. */
  skeleton: React.ReactNode;
  children: (data: T) => React.ReactNode;
}) {
  const { data } = query;
  const error = useLasting(query);
  const waiting = useSettled(data === undefined && !error);
  if (waiting)
    return (
      <div role="status" aria-label={loading} className="appear-late">
        {skeleton}
      </div>
    );
  if (data === undefined)
    return (
      error && <Failure title={failed} error={error} onRetry={query.refetch} />
    );
  return (
    <>
      {error && (
        <Outdated since={query.dataUpdatedAt} onRetry={query.refetch} />
      )}
      {/* What was already there stays readable, but visibly out of date. */}
      <div className={cn("transition-opacity", error && "opacity-60")}>
        {children(data)}
      </div>
    </>
  );
}

function Outdated({
  since,
  onRetry,
}: {
  since: number;
  onRetry: () => Promise<unknown>;
}) {
  const { t, ago } = useI18n();
  return (
    <div
      role="status"
      className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm"
    >
      <p className="text-muted-foreground">
        {t("failure.outdated", { when: ago(new Date(since)) })}
      </p>
      <RetryButton onRetry={onRetry} variant="ghost" size="sm" />
    </div>
  );
}

/** Line in a list of suggestions that says why some may still be missing. */
export function Incomplete<T>({
  query,
  loading,
}: {
  query: Loadable<T>;
  loading: string;
}) {
  const { t } = useI18n();
  const error = useLasting(query);
  if (query.data !== undefined) return null;
  if (!error)
    return (
      <p
        role="status"
        className="text-muted-foreground appear-late px-3 py-2.5 text-sm"
      >
        {loading}
      </p>
    );
  return (
    <div className="flex items-center gap-2 py-1 pr-1 pl-3 text-sm">
      <CircleAlert aria-hidden className="text-destructive size-4 shrink-0" />
      <p role="alert" className="min-w-0 flex-1">
        {t("failure.search")}
      </p>
      <RetryButton onRetry={query.refetch} variant="ghost" size="sm" />
    </div>
  );
}
