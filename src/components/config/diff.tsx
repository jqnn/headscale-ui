import { cn } from "~/lib/utils";

/** Zeigt, welche Zeilen in der config.yaml wegfallen und dazukommen. */
export function Diff({ patch }: { patch: string }) {
  return (
    <pre className="bg-muted max-h-[50vh] overflow-auto rounded-xl py-3 font-mono text-[0.8125rem] leading-relaxed">
      {patch.split("\n").map((line, i) => {
        if (line.startsWith("\\")) return null;
        if (line.startsWith("@@"))
          return i === 0 ? null : (
            <div key={i} className="text-muted-foreground px-4 select-none">
              …
            </div>
          );
        const sign = line.charAt(0);
        return (
          <div
            key={i}
            className={cn(
              "min-w-fit px-4 whitespace-pre",
              sign === "+" && "bg-success/15",
              sign === "-" && "bg-destructive/12",
            )}
          >
            <span className="text-muted-foreground inline-block w-4 select-none">
              {sign === "+" || sign === "-" ? sign : " "}
            </span>
            {line.slice(1)}
          </div>
        );
      })}
    </pre>
  );
}
