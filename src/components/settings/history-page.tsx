"use client";

import { useState } from "react";
import { toast } from "sonner";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Skeleton } from "~/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { auditText, summaryText } from "~/lib/audit-text";

import { api, type RouterOutputs } from "~/trpc/react";
import { Confirm } from "../app/confirm";
import { Empty, Notice, Page, PageHeader } from "../app/page";
import { Diff } from "../config/diff";
import { useDraft } from "../config/draft";
import { BACK } from "./section-page";

type Revision = RouterOutputs["config"]["history"][number];

const OUTCOME = {
  rolled_back: "history.rolledBack",
  failed: "history.failed",
  saved: "history.saved",
} as const;

export function HistoryPage() {
  const { t } = useI18n();
  return (
    <Page>
      <PageHeader back={BACK} title={t("nav.history")} />
      <Tabs defaultValue="config">
        <TabsList className="mb-4">
          <TabsTrigger value="config">{t("history.versions")}</TabsTrigger>
          <TabsTrigger value="audit">{t("history.actions")}</TabsTrigger>
        </TabsList>
        <TabsContent value="config">
          <Revisions />
        </TabsContent>
        <TabsContent value="audit">
          <Audit />
        </TabsContent>
      </Tabs>
    </Page>
  );
}

function Revisions() {
  const i18n = useI18n();
  const { t, dateTime } = i18n;
  const { editable } = useDraft();
  const query = api.config.history.useQuery();
  const [shown, setShown] = useState<Revision | null>(null);
  if (query.error) return <Notice tone="error">{query.error.message}</Notice>;
  if (!query.data) return <Skeleton className="h-40" />;
  if (!query.data.length)
    return <Empty title={t("history.empty")}>{t("history.emptyText")}</Empty>;
  return (
    <>
      <ul className="divide-y border-y">
        {query.data.map((r) => (
          <li key={r.id} className="flex items-center gap-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{summaryText(r.summary, i18n)}</p>
              <p className="text-muted-foreground text-sm">
                {t("history.by", {
                  when: dateTime(r.createdAt),
                  name: r.actor,
                })}
              </p>
              {r.outcome in OUTCOME && (
                <p
                  className={
                    r.outcome === "saved"
                      ? "text-muted-foreground text-sm"
                      : "text-destructive text-sm"
                  }
                >
                  {t(OUTCOME[r.outcome as keyof typeof OUTCOME])}
                </p>
              )}
            </div>
            <Button variant="outline" onClick={() => setShown(r)}>
              {t("common.view")}
            </Button>
          </li>
        ))}
      </ul>
      {shown && (
        <RevisionDialog
          revision={shown}
          editable={editable}
          onClose={() => setShown(null)}
        />
      )}
    </>
  );
}

function RevisionDialog({
  revision,
  editable,
  onClose,
}: {
  revision: Revision;
  editable: boolean;
  onClose: () => void;
}) {
  const i18n = useI18n();
  const { t, dateTime } = i18n;
  const utils = api.useUtils();
  const diff = api.config.diff.useQuery({ id: revision.id });
  const restore = api.config.restore.useMutation();
  const [asking, setAsking] = useState(false);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{summaryText(revision.summary, i18n)}</DialogTitle>
          <DialogDescription>
            {t("history.by", {
              when: dateTime(revision.createdAt),
              name: revision.actor,
            })}
          </DialogDescription>
        </DialogHeader>
        {revision.detail && (
          <pre className="bg-destructive/10 max-h-40 overflow-auto rounded-xl p-4 font-mono text-[0.8125rem] whitespace-pre-wrap">
            {revision.detail}
          </pre>
        )}
        {diff.data !== undefined ? (
          <Diff patch={diff.data} />
        ) : (
          <Skeleton className="h-40" />
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("common.close")}
          </Button>
          {editable && revision.outcome !== "rolled_back" && (
            <Button onClick={() => setAsking(true)}>
              {t("history.restore")}
            </Button>
          )}
        </DialogFooter>
        <Confirm
          open={asking}
          onOpenChange={setAsking}
          title={t("history.restoreAsk")}
          confirm={t("history.restoreConfirm")}
          onConfirm={async () => {
            const result = await restore.mutateAsync({ id: revision.id });
            await utils.invalidate();
            if (result.outcome === "applied" || result.outcome === "saved") {
              toast.success(
                result.outcome === "saved"
                  ? t("history.restoredManual")
                  : t("history.restored"),
              );
              onClose();
            } else
              toast.error(t("history.restoreFailed"), {
                description:
                  "reason" in result
                    ? result.reason
                    : result.problems[0]?.message,
              });
          }}
        >
          {t("history.restoreText")}
        </Confirm>
      </DialogContent>
    </Dialog>
  );
}

function Audit() {
  const i18n = useI18n();
  const { dateTime } = i18n;
  const query = api.config.audit.useQuery();
  if (query.error) return <Notice tone="error">{query.error.message}</Notice>;
  if (!query.data) return <Skeleton className="h-40" />;
  return (
    <ul className="divide-y border-y">
      {query.data.map((e) => (
        <li key={e.id} className="flex flex-wrap gap-x-6 py-2.5">
          <span className="min-w-0 flex-1 basis-72">
            <span className="font-medium">{e.actor}</span> {auditText(e, i18n)}
          </span>
          <span className="text-muted-foreground">{dateTime(e.at)}</span>
        </li>
      ))}
    </ul>
  );
}
