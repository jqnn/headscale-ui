"use client";

import { Loader2, RotateCw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { api } from "~/trpc/react";
import { Confirm } from "../app/confirm";
import { Page, PageHeader } from "../app/page";
import { useDraft } from "../config/draft";
import { ConfigGate } from "../config/gate";
import { OptionGroups } from "../config/option-field";
import { BACK } from "./section-page";

export function SystemPage() {
  const { t } = useI18n();
  const { isAdmin } = useDraft();
  const utils = api.useUtils();
  const status = api.status.get.useQuery().data;
  const [asking, setAsking] = useState(false);
  const restart = api.config.restart.useMutation({
    onSuccess: () => toast.success(t("system.restarted")),
    onSettled: () => utils.invalidate(),
  });
  const online = status?.online;
  return (
    <Page>
      <PageHeader
        title={t("sections.system.title")}
        description={t("sections.system.text")}
        back={BACK}
      />
      <div className="mb-6 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-xl border px-5 py-4">
        <span
          aria-hidden
          className={
            online === undefined
              ? "bg-control size-3 rounded-full"
              : online
                ? "bg-success size-3 rounded-full"
                : "bg-destructive size-3 rounded-full"
          }
        />
        <div className="min-w-0 flex-1 basis-60">
          <p className="font-semibold">
            {online === undefined
              ? t("system.checking")
              : online
                ? t("system.running", {
                    version: status.online
                      ? status.version.replace(/^v/, "")
                      : "",
                  })
                : t("system.down")}
          </p>
          <p className="text-muted-foreground text-sm break-all">
            {status?.online
              ? t("system.health", {
                  url: status.url ?? "",
                  ok: String(status.health.database),
                })
              : status?.problem}
          </p>
        </div>
        {isAdmin && status && (
          <Button
            variant="outline"
            disabled={!status.canRestart || restart.isPending}
            onClick={() => setAsking(true)}
          >
            {restart.isPending ? (
              <Loader2 className="animate-spin" />
            ) : (
              <RotateCw />
            )}
            {t("system.restart")}
          </Button>
        )}
      </div>
      {status && !status.online && status.reason && (
        <div className="mb-6">
          <p className="mb-2 font-medium">{t("system.reason")}</p>
          <pre className="bg-muted max-h-64 overflow-auto rounded-xl p-4 font-mono text-[0.8125rem] whitespace-pre-wrap">
            {status.reason}
          </pre>
        </div>
      )}
      {status && !status.canRestart && isAdmin && (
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
        onConfirm={() => restart.mutateAsync()}
      >
        {t("system.restartText")}
      </Confirm>
    </Page>
  );
}
