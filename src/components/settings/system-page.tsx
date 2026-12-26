"use client";

import { CircleCheck, CircleX, RotateCw, ScrollText } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { api } from "~/trpc/react";
import { Confirm } from "../app/confirm";
import { Loaded } from "../app/loaded";
import { mayOpen } from "../app/nav";
import { Page, PageHeader } from "../app/page";
import { Line } from "../app/skeletons";
import { useCan } from "../app/viewer";
import { ConfigGate } from "../config/gate";
import { OptionGroups } from "../config/option-field";
import { RestartProgress } from "../config/restart-progress";
import { BACK } from "./section-page";

const BOX =
  "flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border px-5 py-4";

export function SystemPage() {
  const { t } = useI18n();
  const can = useCan();
  const utils = api.useUtils();
  const query = api.status.get.useQuery();
  const status = query.data;
  const [asking, setAsking] = useState(false);
  const restart = api.config.restart.useMutation({
    onSuccess: () => toast.success(t("system.restarted")),
    onSettled: () => utils.invalidate(),
  });
  return (
    <Page>
      <PageHeader
        title={t("sections.system.title")}
        description={t("sections.system.text")}
        back={BACK}
      />
      <div className="mb-6">
        <Loaded
          query={query}
          loading={t("system.checking")}
          failed={t("failure.status")}
          skeleton={
            <div className={BOX}>
              <Skeleton className="size-5 rounded-full" />
              <div className="min-w-0 flex-1 basis-60">
                <p>
                  <Line className="w-48" />
                </p>
                <p className="text-sm">
                  <Line className="w-64 max-w-full" />
                </p>
              </div>
            </div>
          }
        >
          {(status) => (
            <div className={BOX}>
              {status.online ? (
                <CircleCheck aria-hidden className="text-success size-5" />
              ) : (
                <CircleX aria-hidden className="text-destructive size-5" />
              )}
              <div className="min-w-0 flex-1 basis-60">
                <p className="font-semibold">
                  {status.online
                    ? t("system.running", {
                        version: status.version.replace(/^v/, ""),
                      })
                    : t("system.down", { answered: String(status.answered) })}
                </p>
                <p className="text-muted-foreground text-sm wrap-anywhere">
                  {status.online
                    ? t("system.health", {
                        url: status.url ?? "",
                        ok: String(status.health.database),
                      })
                    : status.problem}
                </p>
              </div>
              {status.hasLog && mayOpen("/settings/log", can) && (
                <Button variant="outline" asChild>
                  <Link href="/settings/log">
                    <ScrollText />
                    {t("system.log")}
                  </Link>
                </Button>
              )}
              {can("admin") && (
                <Button
                  variant="outline"
                  disabled={!status.canRestart}
                  onClick={() => setAsking(true)}
                >
                  <RotateCw />
                  {t("system.restart")}
                </Button>
              )}
            </div>
          )}
        </Loaded>
      </div>
      {status && !status.online && status.reason && (
        <div className="mb-6">
          <p className="mb-2 font-medium">{t("system.reason")}</p>
          <pre className="bg-muted max-h-64 overflow-auto rounded-xl p-4 font-mono text-[0.8125rem] whitespace-pre-wrap">
            {status.reason}
          </pre>
        </div>
      )}
      {status && !status.canRestart && can("admin") && (
        <p className="text-muted-foreground mb-6 text-sm">
          {t("system.noControl")}
        </p>
      )}
      <ConfigGate>
        <OptionGroups section="system" />
      </ConfigGate>
      <Confirm
        open={asking}
        onOpenChange={setAsking}
        title={t("system.restartAsk")}
        confirm={t("system.restart")}
        progress={<RestartProgress />}
        onConfirm={() => restart.mutateAsync()}
      >
        {t("system.restartText")}
      </Confirm>
    </Page>
  );
}
