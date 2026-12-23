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
import { labelOf } from "~/lib/config/text";
import type { Changes, ConfigProblem } from "~/lib/config/document";

import { markShown } from "~/lib/failure";
import { api, type RouterOutputs } from "~/trpc/react";
import { FormError } from "../app/form-dialog";
import { Notice } from "../app/page";
import { Diff } from "./diff";
import { useDraft } from "./draft";
import { RestartProgress } from "./restart-progress";

type Edit =
  { kind: "changes"; changes: Changes } | { kind: "text"; text: string };
type Preview = RouterOutputs["config"]["preview"];
type Result = RouterOutputs["config"]["commit"];

/** Flow from review to result, for forms and the text view. */
export function useApply(options: {
  onDone: () => void;
  onProblems?: (problems: ConfigProblem[]) => void;
  /**
   * Report errors only through onProblems, because they are already shown there
   * in full.
   */
  quiet?: boolean;
}) {
  const { t } = useI18n();
  const { state } = useDraft();
  const utils = api.useUtils();
  const [edit, setEdit] = useState<Edit | null>(null);
  const [shown, setShown] = useState<Preview | null>(null);
  const [failure, setFailure] = useState<Extract<
    Result,
    { reason: string }
  > | null>(null);
  const previewing = api.config.preview.useMutation();
  const applying = api.config.commit.useMutation();

  const fail = (problems: ConfigProblem[]) => {
    options.onProblems?.(problems);
    if (options.quiet) return;
    toast.error(problems[0]?.message ?? t("config.invalid"), {
      description:
        problems.length > 1
          ? t("config.moreErrors", { n: problems.length - 1 })
          : undefined,
    });
  };

  const run = async (target: Edit) => {
    const hash = state?.file?.hash;
    if (!hash) return;
    const result = await applying.mutateAsync({ edit: target, hash });
    await utils.invalidate();
    setEdit(null);
    if (result.outcome === "invalid") return fail(result.problems);
    if ("reason" in result) return setFailure(result);
    options.onDone();
    toast.success(
      result.outcome === "saved"
        ? t("config.savedRestart")
        : t("config.applied"),
    );
  };

  const show = async (target: Edit) => {
    const preview = await previewing.mutateAsync(target);
    if (preview.problems.length) {
      fail(preview.problems);
      return null;
    }
    return preview;
  };

  return {
    busy: applying.isPending,
    loading: previewing.isPending,
    view: async (target: Edit) => {
      const preview = await show(target);
      if (!preview) return;
      applying.reset();
      setShown(preview);
      setEdit(target);
    },
    /** Applies immediately; only risky changes show the review first. */
    apply: async (target: Edit) => {
      const preview = await show(target);
      if (!preview) return;
      if (preview.unchanged) return options.onDone();
      if (preview.risks.length) {
        setShown(preview);
        setEdit(target);
      } else await run(target).catch(() => undefined);
    },
    dialogs: (
      <>
        <Dialog
          open={edit !== null}
          onOpenChange={(open) => !open && !applying.isPending && setEdit(null)}
        >
          <DialogContent className="sm:max-w-2xl">
            <DialogHeader>
              <DialogTitle>{t("config.previewTitle")}</DialogTitle>
              <DialogDescription>
                {!state?.canRestart
                  ? t("config.previewManual")
                  : state.file?.upgrade === "needed"
                    ? t("config.previewUpgrade")
                    : t("config.previewText")}
              </DialogDescription>
            </DialogHeader>
            {shown?.risks.map((risk) => (
              <Notice key={risk} tone="warning">
                {risk}
              </Notice>
            ))}
            {applying.error && <FormError error={applying.error} />}
            {shown && <Diff patch={shown.diff} />}
            {applying.isPending && state?.canRestart && <RestartProgress />}
            <DialogFooter>
              <Button
                variant="outline"
                disabled={applying.isPending}
                onClick={() => setEdit(null)}
              >
                {t("common.back")}
              </Button>
              <Button
                busy={applying.isPending}
                onClick={() => edit && run(edit).catch(markShown)}
              >
                {t("common.apply")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog
          open={failure !== null}
          onOpenChange={(open) => !open && setFailure(null)}
        >
          <DialogContent className="sm:max-w-xl">
            <DialogHeader>
              <DialogTitle>
                {failure?.outcome === "rolled_back"
                  ? t("config.rolledBack")
                  : t("config.down")}
              </DialogTitle>
              <DialogDescription>
                {failure?.outcome === "rolled_back"
                  ? t("config.rolledBackText")
                  : failure?.outcome === "failed" && failure.kept
                    ? t("config.keptText")
                    : t("config.failedText")}
              </DialogDescription>
            </DialogHeader>
            <pre className="bg-muted max-h-64 overflow-auto rounded-xl p-4 font-mono text-[0.8125rem] whitespace-pre-wrap">
              {failure?.reason}
            </pre>
            <DialogFooter>
              <Button onClick={() => setFailure(null)}>
                {t("config.understood")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    ),
  };
}

/**
 * Bar at the bottom edge while there are changes that have not been applied.
 */
export function DraftBar() {
  const i18n = useI18n();
  const { t, listing } = i18n;
  const draft = useDraft();
  const keys = Object.keys(draft.changes);
  /** Which of the two buttons is waiting for the preview. */
  const [viewing, setViewing] = useState(false);
  const { apply, view, busy, loading, dialogs } = useApply({
    onDone: draft.discard,
    onProblems: (problems) =>
      draft.setServerProblems(
        Object.fromEntries(
          problems.flatMap((p) => (p.key ? [[p.key, p.message]] : [])),
        ),
      ),
  });

  const names = [
    ...new Set(
      keys.map((key) =>
        key === "oidc" ? t("config.removeSignIn") : labelOf(key, i18n),
      ),
    ),
  ];
  const title =
    names.length > 2
      ? t("config.changes", { n: names.length })
      : listing(names);
  const edit: Edit = { kind: "changes", changes: draft.changes };

  return (
    <>
      {keys.length > 0 && (
        <div
          role="region"
          aria-label={t("config.openChanges")}
          className="animate-in slide-in-from-bottom-6 fade-in fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-[50rem] duration-200 md:right-6 md:bottom-6 md:left-[calc(13.25rem+1.5rem)]"
        >
          <div className="dark:bg-popover dark:ring-border flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-[#1d1a24] p-3 pl-5 text-white shadow-lg dark:ring-1">
            <div className="min-w-0 flex-1 basis-56">
              <p className="font-semibold wrap-anywhere">{title}</p>
              {busy && draft.state?.canRestart ? (
                <RestartProgress />
              ) : (
                <p className="text-sm text-[#c3bfcc]">
                  {draft.state?.canRestart
                    ? t("config.restartHint")
                    : t("config.restartManual")}
                </p>
              )}
            </div>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                disabled={busy}
                className="text-[#dedae5] hover:bg-white/10 hover:text-white"
                onClick={draft.discard}
              >
                {t("common.discard")}
              </Button>
              <Button
                variant="ghost"
                busy={loading && viewing}
                disabled={busy || loading}
                className="text-[#dedae5] hover:bg-white/10 hover:text-white"
                onClick={() => {
                  setViewing(true);
                  view(edit).catch(() => undefined);
                }}
              >
                {t("common.view")}
              </Button>
              <Button
                busy={busy || (loading && !viewing)}
                disabled={loading}
                className="bg-white text-[#1d1a24] hover:bg-white/90"
                onClick={() => {
                  setViewing(false);
                  apply(edit).catch(() => undefined);
                }}
              >
                {t("common.apply")}
              </Button>
            </div>
          </div>
        </div>
      )}
      {dialogs}
    </>
  );
}
