"use client";

import { CircleAlert } from "lucide-react";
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
import { Loaded } from "../app/loaded";
import { Empty, Page, PageHeader } from "../app/page";
import { RowsSkeleton } from "../app/skeletons";
import { Diff } from "../config/diff";
import { useDraft } from "../config/draft";
import { RestartProgress } from "../config/restart-progress";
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
  return (
    <>
      <Loaded
        query={query}
        loading={t("history.loading")}
        failed={t("failure.history")}
        skeleton={<RowsSkeleton className="py-3" />}
      >
        {(revisions) =>
          revisions.length === 0 ? (
            <Empty title={t("history.empty")}>{t("history.emptyText")}</Empty>
          ) : (
            <ul className="divide-y border-y">
              {revisions.map((r) => (
                <li key={r.id} className="flex items-center gap-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 font-medium wrap-anywhere">
                      {summaryText(r.summary, i18n)}
                    </p>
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
                            : "text-destructive flex items-start gap-1.5 text-sm"
                        }
                      >
                        {r.outcome !== "saved" && (
                          <CircleAlert
                            aria-hidden
                            className="mt-0.5 size-4 shrink-0"
                          />
                        )}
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
          )
        }
      </Loaded>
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
        <Loaded
          query={diff}
          loading={t("history.loading")}
          failed={t("failure.diff")}
          skeleton={<Skeleton className="block h-40 rounded-xl" />}
        >
          {(patch) => <Diff patch={patch} />}
        </Loaded>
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
          progress={<RestartProgress />}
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
              throw new Error(
                `${t("history.restoreFailed")}\n${
                  "reason" in result
                    ? result.reason
                    : (result.problems[0]?.message ?? "")
                }`,
              );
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
  const { t, dateTime } = i18n;
  const query = api.config.audit.useQuery();
  return (
    <Loaded
      query={query}
      loading={t("history.loading")}
      failed={t("failure.history")}
      skeleton={<RowsSkeleton action={null} className="py-2.5" />}
    >
      {(events) =>
        events.length === 0 ? (
          <Empty title={t("history.noActions")}>
            {t("history.noActionsText")}
          </Empty>
        ) : (
          <ul className="divide-y border-y">
            {events.map((e) => (
              <li key={e.id} className="flex flex-wrap gap-x-6 py-2.5">
                <span className="min-w-0 flex-1 basis-72 wrap-anywhere">
                  <span className="font-medium">{e.actor}</span>{" "}
                  {auditText(e, i18n)}
                </span>
                <span className="text-muted-foreground">{dateTime(e.at)}</span>
              </li>
            ))}
          </ul>
        )
      }
    </Loaded>
  );
}
