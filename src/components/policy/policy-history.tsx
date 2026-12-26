"use client";

import { useState } from "react";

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
import { actorName } from "~/lib/audit-text";
import { capital } from "~/lib/format";
import { policyChangeText } from "~/lib/policy/changes";
import { api, type RouterOutputs } from "~/trpc/react";
import { Confirm } from "../app/confirm";
import { Loaded } from "../app/loaded";
import { Empty } from "../app/page";
import { RowsSkeleton } from "../app/skeletons";
import { Diff } from "../config/diff";
import { Effect } from "./effect";
import { usePolicy } from "./use-policy";

type Revision = RouterOutputs["policy"]["history"][number];

function useWords() {
  const i18n = useI18n();
  const { t, dateTime } = i18n;
  return {
    title: (r: Revision) => capital(policyChangeText(r.summary, i18n)),
    by: (r: Revision) =>
      r.actor === null
        ? t("history.outside", { when: dateTime(r.createdAt) })
        : t("history.by", {
            when: dateTime(r.createdAt),
            name: actorName(r.actor, i18n),
          }),
  };
}

/** Every state of the access rules, latest change first. */
export function PolicyHistory() {
  const { t } = useI18n();
  const words = useWords();
  const query = api.policy.history.useQuery();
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
            <Empty title={t("history.empty")}>
              {t("history.rulesEmptyText")}
            </Empty>
          ) : (
            <ul className="divide-y border-y">
              {revisions.map((r) => (
                <li key={r.id} className="flex items-center gap-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 font-medium wrap-anywhere">
                      {words.title(r)}
                    </p>
                    <p className="text-muted-foreground text-sm">
                      {words.by(r)}
                    </p>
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
        <RevisionDialog revision={shown} onClose={() => setShown(null)} />
      )}
    </>
  );
}

function RevisionDialog({
  revision,
  onClose,
}: {
  revision: Revision;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const words = useWords();
  const utils = api.useUtils();
  const query = api.policy.revision.useQuery({ id: revision.id });
  const { text, editable, commit } = usePolicy();
  const [asking, setAsking] = useState(false);
  const before = query.data?.before;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{words.title(revision)}</DialogTitle>
          <DialogDescription>{words.by(revision)}</DialogDescription>
        </DialogHeader>
        <Loaded
          query={query}
          loading={t("history.loading")}
          failed={t("failure.diff")}
          skeleton={<Skeleton className="block h-40 rounded-xl" />}
        >
          {({ patch }) => <Diff patch={patch} />}
        </Loaded>
        {editable && before === text && (
          <p className="text-muted-foreground text-sm">
            {t("history.sameRules")}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("common.close")}
          </Button>
          {editable && before !== undefined && before !== text && (
            <Button onClick={() => setAsking(true)}>
              {t("history.restore")}
            </Button>
          )}
        </DialogFooter>
        {before !== undefined && (
          <Confirm
            open={asking}
            onOpenChange={setAsking}
            title={t("history.restoreAsk")}
            confirm={t("history.restoreConfirm")}
            onConfirm={async () => {
              await commit(before, t("history.restoredRules"), {
                restored: true,
              });
              await utils.policy.history.invalidate();
              onClose();
            }}
          >
            <p className="mb-4">{t("history.restoreRules")}</p>
            <Effect next={before} />
          </Confirm>
        )}
      </DialogContent>
    </Dialog>
  );
}
