"use client";

import { Loader2, RotateCw } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "~/components/ui/button";
import { SECTIONS } from "~/lib/config/catalog";
import { api } from "~/trpc/react";
import { Confirm } from "../app/confirm";
import { Page, PageHeader } from "../app/page";
import { useDraft } from "../config/draft";
import { ConfigGate } from "../config/gate";
import { OptionGroups } from "../config/option-field";
import { BACK } from "./section-page";

export function SystemPage() {
  const { isAdmin } = useDraft();
  const utils = api.useUtils();
  const status = api.status.get.useQuery().data;
  const [asking, setAsking] = useState(false);
  const restart = api.config.restart.useMutation({
    onSuccess: () => toast.success("Headscale ist neu gestartet."),
    onSettled: () => utils.invalidate(),
  });
  const online = status?.online;
  return (
    <Page>
      <PageHeader
        title={SECTIONS.system.title}
        description={SECTIONS.system.description}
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
              ? "Prüfe Headscale"
              : online
                ? `Headscale ${status.online ? status.version.replace(/^v/, "") : ""} läuft`
                : "Headscale antwortet nicht"}
          </p>
          <p className="text-muted-foreground text-sm break-all">
            {status?.online
              ? `${status.url}, Datenbank ${status.health.database ? "in Ordnung" : "nicht erreichbar"}`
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
            Neu starten
          </Button>
        )}
      </div>
      {status && !status.online && status.reason && (
        <div className="mb-6">
          <p className="mb-2 font-medium">Daran scheitert der Start</p>
          <pre className="bg-muted max-h-64 overflow-auto rounded-xl p-4 font-mono text-[0.8125rem] whitespace-pre-wrap">
            {status.reason}
          </pre>
        </div>
      )}
      {status && !status.canRestart && isAdmin && (
        <p className="text-muted-foreground mb-6 text-sm">
          Neustarts sind nicht eingerichtet. Setze HEADSCALE_CONTROL auf docker
          oder command, damit Änderungen von hier aus wirksam werden.
        </p>
      )}
      <ConfigGate>
        <OptionGroups section="system" />
      </ConfigGate>
      <Confirm
        open={asking}
        onOpenChange={setAsking}
        title="Headscale neu starten?"
        confirm="Neu starten"
        onConfirm={() => restart.mutateAsync()}
      >
        Das dauert wenige Sekunden. Verbundene Geräte erreichen sich weiter.
      </Confirm>
    </Page>
  );
}
