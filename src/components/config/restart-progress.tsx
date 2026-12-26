"use client";

import { useI18n } from "~/i18n";
import { api } from "~/trpc/react";
import { Progress } from "../app/progress";

/** What the server is doing while it applies something and restarts. */
export function RestartProgress() {
  const { t } = useI18n();
  const { data } = api.config.progress.useQuery(undefined, {
    refetchInterval: 700,
    gcTime: 0,
  });
  const step = data?.step ?? "check";
  const at = {
    check: 0.5,
    save: 0.8,
    restart: 1.2,
    wait: 1.6 + 1.4 * (data?.share ?? 0),
  };
  return (
    <Progress at={at[step]} of={3}>
      {data?.undo && `${t("config.progress.undo")} `}
      {t(`config.progress.${step}`, { left: data?.secondsLeft ?? 0 })}
    </Progress>
  );
}
