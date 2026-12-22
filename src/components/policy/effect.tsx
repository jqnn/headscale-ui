"use client";

import { Minus, Plus } from "lucide-react";
import { useMemo } from "react";

import { count } from "~/lib/format";
import { compareReach } from "~/lib/policy/evaluate";
import { summarize } from "~/lib/policy/summary";
import { parsePolicy } from "~/lib/policy/model";
import { useNetwork, usePolicy } from "./use-policy";

const LIMIT = 5;

/** Sagt vor dem Speichern, was sich für die vorhandenen Geräte ändert. */
export function Effect({ next }: { next: string }) {
  const { policy } = usePolicy();
  const net = useNetwork();
  const lines = useMemo(
    () =>
      summarize(compareReach(policy, parsePolicy(next).policy, net), net.nodes),
    [policy, next, net],
  );
  if (!net.nodes.length) return null;
  return (
    <div className="bg-muted rounded-xl px-4 py-3" role="status">
      <p className="font-medium">
        {lines.length
          ? "Das ändert sich für deine Geräte"
          : "Für deine jetzigen Geräte ändert sich nichts"}
      </p>
      {lines.length > 0 && (
        <ul className="mt-1.5 space-y-0.5 text-sm">
          {lines.slice(0, LIMIT).map((line) => (
            <li
              key={line.text}
              className="flex items-start gap-2 [&_svg]:mt-0.5 [&_svg]:size-4 [&_svg]:shrink-0"
            >
              {line.gained ? (
                <Plus className="text-success" />
              ) : (
                <Minus className="text-destructive" />
              )}
              {line.text}
            </li>
          ))}
          {lines.length > LIMIT && (
            <li className="text-muted-foreground pl-6">
              und{" "}
              {count(
                lines.length - LIMIT,
                "weitere Änderung",
                "weitere Änderungen",
              )}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
