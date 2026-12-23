import { Skeleton } from "~/components/ui/skeleton";
import { cn } from "~/lib/utils";

/** A gray bar exactly as tall as the line of text it stands for. */
export function Line({ className }: { className?: string }) {
  return (
    <span className="flex h-[1lh] items-center">
      <Skeleton className={cn("h-[0.8em] rounded-sm", className)} />
    </span>
  );
}

const WIDTHS = ["w-40", "w-28", "w-48", "w-36", "w-44"];

/** Rows with a title and a line below, as in most lists here. */
export function RowsSkeleton({
  rows = 3,
  avatar,
  action = "w-24",
  className = "min-h-16 py-2.5",
  bordered = true,
}: {
  rows?: number;
  /** Size of the picture at the start. */
  avatar?: string;
  /** Width of what is on the right; null: nothing. */
  action?: string | null;
  className?: string;
  bordered?: boolean;
}) {
  return (
    <ul aria-hidden className={cn("divide-y", bordered && "border-y")}>
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className={cn("flex items-center gap-4", className)}>
          {avatar && (
            <Skeleton className={cn("shrink-0 rounded-full", avatar)} />
          )}
          <div className="min-w-0 flex-1">
            <p>
              <Line className={WIDTHS[i % WIDTHS.length]} />
            </p>
            <p className="text-sm">
              <Line className="w-56 max-w-[70%]" />
            </p>
          </div>
          {action && <Skeleton className={cn("h-9.5 rounded-[9px]", action)} />}
        </li>
      ))}
    </ul>
  );
}

/** Settings: label and explanation on the left, input on the right. */
export function FieldsSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div aria-hidden className="divide-y border-t pt-2">
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className="grid gap-2 py-3.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] sm:gap-8"
        >
          <div>
            <p>
              <Line className={WIDTHS[i % WIDTHS.length]} />
            </p>
            <p className="text-sm">
              <Line className="w-56 max-w-full" />
            </p>
          </div>
          <Skeleton className="h-9.5 rounded-[9px]" />
        </div>
      ))}
    </div>
  );
}
