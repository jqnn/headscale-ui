"use client";

import { useState } from "react";
import { toast } from "sonner";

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
import { auditText } from "~/lib/audit-text";
import { dateTime } from "~/lib/format";
import { api, type RouterOutputs } from "~/trpc/react";
import { Confirm } from "../app/confirm";
import { Empty, Notice, Page, PageHeader } from "../app/page";
import { Diff } from "../config/diff";
import { useDraft } from "../config/draft";
import { BACK } from "./section-page";

type Revision = RouterOutputs["config"]["history"][number];

const OUTCOME: Record<string, string> = {
  rolled_back: "Zurückgenommen, weil Headscale damit nicht startete",
  failed: "Fehlgeschlagen",
  saved: "Gespeichert, Neustart von Hand",
};

export function HistoryPage() {
  return (
    <Page>
      <PageHeader back={BACK} title="Verlauf" />
      <Tabs defaultValue="config">
        <TabsList className="mb-4">
          <TabsTrigger value="config">Stände der config.yaml</TabsTrigger>
          <TabsTrigger value="audit">Alle Aktionen</TabsTrigger>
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
  const { editable } = useDraft();
  const query = api.config.history.useQuery();
  const [shown, setShown] = useState<Revision | null>(null);
  if (query.error) return <Notice tone="error">{query.error.message}</Notice>;
  if (!query.data) return <Skeleton className="h-40" />;
  if (!query.data.length)
    return (
      <Empty title="Noch keine Änderungen">
        Sobald du eine Einstellung änderst, liegt hier der vorige Stand zum
        Zurückholen.
      </Empty>
    );
  return (
    <>
      <ul className="divide-y border-y">
        {query.data.map((r) => (
          <li key={r.id} className="flex items-center gap-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{r.summary}</p>
              <p className="text-muted-foreground text-sm">
                {dateTime(r.createdAt)} von {r.actor}
              </p>
              {OUTCOME[r.outcome] && (
                <p
                  className={
                    r.outcome === "saved"
                      ? "text-muted-foreground text-sm"
                      : "text-destructive text-sm"
                  }
                >
                  {OUTCOME[r.outcome]}
                </p>
              )}
            </div>
            <Button variant="outline" onClick={() => setShown(r)}>
              Ansehen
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
  const utils = api.useUtils();
  const diff = api.config.diff.useQuery({ id: revision.id });
  const restore = api.config.restore.useMutation();
  const [asking, setAsking] = useState(false);
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{revision.summary}</DialogTitle>
          <DialogDescription>
            {dateTime(revision.createdAt)} von {revision.actor}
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
            Schließen
          </Button>
          {editable && revision.outcome !== "rolled_back" && (
            <Button onClick={() => setAsking(true)}>
              Stand davor wiederherstellen
            </Button>
          )}
        </DialogFooter>
        <Confirm
          open={asking}
          onOpenChange={setAsking}
          title="Diesen Stand wiederherstellen?"
          confirm="Wiederherstellen"
          onConfirm={async () => {
            const result = await restore.mutateAsync({ id: revision.id });
            await utils.invalidate();
            if (result.outcome === "applied" || result.outcome === "saved") {
              toast.success(
                result.outcome === "saved"
                  ? "Wiederhergestellt. Starte Headscale jetzt neu."
                  : "Wiederhergestellt. Headscale läuft damit.",
              );
              onClose();
            } else
              toast.error("Der Stand ließ sich nicht wiederherstellen.", {
                description:
                  "reason" in result
                    ? result.reason
                    : result.problems[0]?.message,
              });
          }}
        >
          Die config.yaml bekommt den Inhalt von vor dieser Änderung. Auch
          alles, was du danach geändert hast, ist dann wieder weg. Headscale
          startet dafür neu.
        </Confirm>
      </DialogContent>
    </Dialog>
  );
}

function Audit() {
  const query = api.config.audit.useQuery();
  if (query.error) return <Notice tone="error">{query.error.message}</Notice>;
  if (!query.data) return <Skeleton className="h-40" />;
  return (
    <ul className="divide-y border-y">
      {query.data.map((e) => (
        <li key={e.id} className="flex flex-wrap gap-x-6 py-2.5">
          <span className="min-w-0 flex-1 basis-72">
            <span className="font-medium">{e.actor}</span> {auditText(e)}
          </span>
          <span className="text-muted-foreground">{dateTime(e.at)}</span>
        </li>
      ))}
    </ul>
  );
}
