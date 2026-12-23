import { cn } from "cn";

function Skeleton({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="skeleton"
      aria-hidden
      className={cn(
        "bg-foreground/8 block animate-pulse rounded-md",
        className,
      )}
      {...props}
    />
  );
}

export { Skeleton };
