"use client";

import { Minus, Plus } from "lucide-react";
import { useMemo } from "react";

import { useI18n } from "~/i18n";

import { compareReach } from "~/lib/policy/evaluate";
import { summarize } from "~/lib/policy/summary";
import { parsePolicy } from "~/lib/policy/model";
import { Incomplete } from "../app/loaded";
import { useNetworkQuery, usePolicy } from "./use-policy";

const LIMIT = 5;

/** Says before saving what changes for the existing devices. */
export function Effect({ next }: { next: string }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { policy } = usePolicy();
  const network = useNetworkQuery();
  const net = network.data;
  const { lines, more } = useMemo(
    () =>
      net
        ? summarize(
            compareReach(policy, parsePolicy(next).policy, net),
            net.nodes,
            i18n,
            LIMIT,
          )
        : { lines: [], more: 0 },
    [policy, next, net, i18n],
  );
  // "Nothing changes" would be a claim nobody has checked yet.
  if (!net)
    return <Incomplete query={network} loading={t("network.loading")} />;
  if (!net.nodes.length) return null;
  return (
    <div className="bg-muted rounded-xl px-4 py-3" role="status">
      <p className="font-medium">
        {lines.length ? t("access.effect") : t("access.noEffect")}
      </p>
      {lines.length > 0 && (
        <ul className="mt-1.5 space-y-0.5 text-sm">
          {lines.map((line) => (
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
          {more > 0 && (
            <li className="text-muted-foreground pl-6">
              {t("access.moreEffects", { n: more })}
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
