import { useMemo } from "react";
import { encode } from "uqr";

import { cn } from "~/lib/utils";

/** Always dark on white: in dark mode, too, that is what cameras expect. */
export function QrCode({
  text,
  label,
  className,
}: {
  text: string;
  label: string;
  className?: string;
}) {
  const { size, path } = useMemo(() => {
    const { size, data } = encode(text, { border: 2 });
    const path = data.flatMap((row, y) =>
      row.flatMap((on, x) => (on ? [`M${x} ${y}h1v1h-1z`] : [])),
    );
    return { size, path: path.join("") };
  }, [text]);
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className={cn("size-48 rounded-xl border bg-white", className)}
    >
      <path d={path} className="fill-black" />
    </svg>
  );
}
