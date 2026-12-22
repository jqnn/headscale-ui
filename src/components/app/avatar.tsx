"use client";

import { Tag } from "lucide-react";
import { useState } from "react";

import { cn } from "~/lib/utils";

/** Fixed color per name, so people are recognizable everywhere. */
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

/** Picture of a person; without a picture or connection, their initial. */
export function Avatar({
  name,
  src,
  kind = "person",
  className,
}: {
  name: string;
  src?: string | null;
  kind?: "person" | "tag";
  className?: string;
}) {
  const [broken, setBroken] = useState<string | null>(null);
  if (src && src !== broken)
    return (
      // next/image would route third-party pictures through our server.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setBroken(src)}
        className={cn("size-7 shrink-0 rounded-full object-cover", className)}
      />
    );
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
