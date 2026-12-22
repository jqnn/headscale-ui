import { Tag } from "lucide-react";

import { cn } from "~/lib/utils";

/** Feste Farbe je Name, damit man Personen überall wiedererkennt. */
const COLORS = [
  "bg-[#e4d3f3] text-[#4a2470] dark:bg-[#4b3363] dark:text-[#e6d3f7]",
  "bg-[#cfe5f5] text-[#134a70] dark:bg-[#23465e] dark:text-[#cde6f8]",
  "bg-[#fbe0b8] text-[#6d4300] dark:bg-[#5a4119] dark:text-[#fbe0b8]",
  "bg-[#cfeadd] text-[#17523a] dark:bg-[#234f3c] dark:text-[#cdeedd]",
  "bg-[#fbd5d5] text-[#7a2323] dark:bg-[#5f2d2f] dark:text-[#fcd9d9]",
  "bg-[#dfe3f7] text-[#303a78] dark:bg-[#363f6e] dark:text-[#dce1fa]",
];

export const colorOf = (name: string) => {
  let sum = 0;
  for (const char of name) sum = (sum * 31 + char.codePointAt(0)!) % 9973;
  return COLORS[sum % COLORS.length];
};

export function Avatar({
  name,
  kind = "person",
  className,
}: {
  name: string;
  kind?: "person" | "tag";
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-full text-[0.8125rem] font-semibold",
        kind === "tag" ? "bg-secondary text-muted-foreground" : colorOf(name),
        className,
      )}
    >
      {kind === "tag" ? (
        <Tag className="size-3.5" />
      ) : (
        name.charAt(0).toUpperCase()
      )}
    </span>
  );
}
