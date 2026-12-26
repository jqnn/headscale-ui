"use client";

import { useMutation } from "@tanstack/react-query";
import {
  Download,
  MoreHorizontal,
  RotateCcw,
  Trash2,
  Upload,
} from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { basePath } from "~/lib/base-path";
import { api, type RouterOutputs } from "~/trpc/react";
import { Confirm } from "../app/confirm";
import { Toggle } from "../app/form-dialog";
import { Loaded } from "../app/loaded";
import { Empty, Notice, Page, PageHeader, Section } from "../app/page";
import { RowsSkeleton } from "../app/skeletons";
import { useCan } from "../app/viewer";
import { FailureDialog, type Failure } from "../config/failure-dialog";
import { RestartProgress } from "../config/restart-progress";
import { BACK } from "./section-page";

type State = RouterOutputs["backup"]["get"];
type Backup = State["backups"][number];

const FILES = `${basePath}/api/backup`;

export function BackupPage() {
  const { t, ago } = useI18n();
  const utils = api.useUtils();
  const query = api.backup.get.useQuery();
  const refresh = () => utils.backup.get.invalidate();
  const create = api.backup.create.useMutation({
    onSuccess: () => toast.success(t("backup.done")),
    onSettled: refresh,
  });
  const possible = query.data?.access?.state === "ok";
  return (
    <Page>
      <PageHeader
        back={BACK}
        title={t("nav.backup")}
        description={t("backup.text")}
        actions={
          <Button
            busy={create.isPending}
            disabled={!possible}
            onClick={() => create.mutate()}
          >
            {t("backup.now")}
          </Button>
        }
      />
      <Loaded
        query={query}
        loading={t("backup.loading")}
        failed={t("backup.failed")}
        skeleton={<RowsSkeleton />}
      >
        {(state) => (
          <>
            <div className="mb-6 space-y-3 empty:hidden">
              {state.access?.state === "impossible" && (
                <Notice tone="warning">
                  <p className="font-semibold">{t("backup.impossible")}</p>
                  <p className="text-sm">
                    {state.access.reason} {t("backup.impossibleHelp")}
                  </p>
                </Notice>
              )}
              {state.access?.state === "ok" &&
                state.access.database === "postgres" && (
                  <Notice tone="warning">{t("backup.postgres")}</Notice>
                )}
              {state.failure && (
                <Notice tone="error">
                  <p className="font-semibold">
                    {t("backup.lastFailed", { when: ago(state.failure.at) })}
                  </p>
                  <p className="text-sm">{state.failure.text}</p>
                </Notice>
              )}
            </div>
            {(possible || state.nightly) && <Nightly saved={state.nightly} />}
            <Section title={t("backup.list")}>
              <Backups state={state} onChanged={refresh} />
            </Section>
          </>
        )}
      </Loaded>
    </Page>
  );
}

function Nightly({ saved }: { saved: boolean }) {
  const { t } = useI18n();
  const utils = api.useUtils();
  const save = api.backup.setNightly.useMutation({
    scope: { id: "nightly-backup" },
    meta: { undone: true },
    onSuccess: () => utils.backup.get.invalidate(),
  });
  return (
    <Section>
      <Toggle
        id="nightly"
        label={t("backup.nightly")}
        help={t("backup.nightlyHelp")}
        checked={save.isPending ? save.variables : saved}
        onChange={(on) => save.mutate(on)}
      />
    </Section>
  );
}

function Backups({
  state: { backups, canRestart, installed },
  onChanged,
}: {
  state: State;
  onChanged: () => Promise<void>;
}) {
  const { t, dateTime, size, listing } = useI18n();
  const owner = useCan()("owner");
  const utils = api.useUtils();
  const [asking, setAsking] = useState<{
    kind: "restore" | "delete";
    backup: Backup;
  } | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const remove = api.backup.delete.useMutation({ onSettled: onChanged });
  const restore = api.backup.restore.useMutation({
    // Everything Headscale has told so far may be different now.
    onSettled: () => utils.invalidate(),
    onSuccess: (result) => {
      if (result.outcome !== "restored")
        setFailure({
          title:
            result.outcome === "rolled_back"
              ? t("config.rolledBack")
              : t("config.down"),
          text:
            result.outcome === "rolled_back"
              ? t("backup.rolledBack")
              : t("backup.failedText"),
          reason: result.reason,
        });
      else if (result.connected) toast.success(t("backup.restored"));
      else toast.warning(t("backup.restoredNoKey"), { duration: Infinity });
    },
  });
  const versionOf = (backup: Backup) => backup.headscale.replace(/^v/, "");
  const date = asking ? dateTime(asking.backup.createdAt) : "";

  return (
    <>
      {backups.length === 0 ? (
        <Empty title={t("backup.empty")}>{t("backup.emptyText")}</Empty>
      ) : (
        <>
          <ul className="divide-y border-y">
            {backups.map((backup) => {
              const when = dateTime(backup.createdAt);
              return (
                <li
                  key={backup.name}
                  className="flex min-h-16 items-center gap-2 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{when}</p>
                    <p className="text-muted-foreground text-sm wrap-anywhere">
                      {[
                        t(`backup.reasons.${backup.reason}`, {
                          by: backup.by ?? "",
                        }),
                        `Headscale ${versionOf(backup)}`,
                        size(backup.size),
                      ].join(", ")}
                    </p>
                    {backup.missing.length > 0 && (
                      <p className="text-muted-foreground text-sm wrap-anywhere">
                        {t("backup.missing", {
                          files: listing(backup.missing),
                        })}
                      </p>
                    )}
                  </div>
                  {owner && (
                    <Button variant="ghost" size="icon" asChild>
                      <a
                        href={`${FILES}/${backup.name}`}
                        download
                        aria-label={`${t("backup.download")}: ${when}`}
                        title={t("backup.download")}
                      >
                        <Download />
                      </a>
                    </Button>
                  )}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t("backup.actions", { date: when })}
                      >
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem
                        disabled={!canRestart || backup.database !== "sqlite"}
                        onSelect={() =>
                          backup.fits
                            ? setAsking({ kind: "restore", backup })
                            : setFailure({
                                title: t("backup.otherTitle", {
                                  installed: (installed ?? "").replace("v", ""),
                                }),
                                text: t("backup.otherText", {
                                  version: versionOf(backup),
                                }),
                              })
                        }
                      >
                        <RotateCcw />
                        {t("backup.restore")}
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        variant="destructive"
                        onSelect={() => setAsking({ kind: "delete", backup })}
                      >
                        <Trash2 />
                        {t("common.remove")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </li>
              );
            })}
          </ul>
          <p className="text-muted-foreground mt-3 text-sm">
            {t(owner ? "backup.safe" : "backup.safeAdmin")}
          </p>
        </>
      )}
      {!canRestart && (
        <p className="text-muted-foreground mt-3 text-sm">
          {t("backup.noRestart")}
        </p>
      )}
      {owner && <UploadFile onDone={onChanged} />}

      <Confirm
        open={asking?.kind === "restore"}
        onOpenChange={() => setAsking(null)}
        title={t("backup.restoreAsk", { date })}
        confirm={t("backup.restore")}
        destructive
        progress={<RestartProgress />}
        onConfirm={async () =>
          asking && restore.mutateAsync({ name: asking.backup.name })
        }
      >
        <p>{t("backup.restoreText")}</p>
        <p className="mt-2">{t("backup.restoreSaved")}</p>
      </Confirm>
      <Confirm
        open={asking?.kind === "delete"}
        onOpenChange={() => setAsking(null)}
        title={t("backup.deleteAsk", { date })}
        confirm={t("common.remove")}
        destructive
        onConfirm={async () =>
          asking && remove.mutateAsync({ name: asking.backup.name })
        }
      >
        {t("backup.deleteText")}
      </Confirm>
      <FailureDialog failure={failure} onClose={() => setFailure(null)} />
    </>
  );
}

function UploadFile({ onDone }: { onDone: () => Promise<void> }) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const send = useMutation({
    mutationFn: async (file: File) => {
      const response = await fetch(FILES, {
        method: "POST",
        headers: { "Content-Type": "application/gzip" },
        body: file,
      });
      if (!response.ok) throw new Error(await response.text());
    },
    onSuccess: () => toast.success(t("backup.uploaded")),
    onSettled: onDone,
  });
  return (
    <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className="text-muted-foreground">{t("backup.uploadText")}</p>
      <Button
        variant="outline"
        busy={send.isPending}
        onClick={() => input.current?.click()}
      >
        <Upload />
        {t("backup.upload")}
      </Button>
      <input
        ref={input}
        type="file"
        accept=".gz,application/gzip"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) send.mutate(file);
          // The same file again should count as a new choice.
          e.target.value = "";
        }}
      />
    </div>
  );
}
