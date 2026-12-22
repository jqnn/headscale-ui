"use client";

import { Loader2 } from "lucide-react";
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
import { OPTION } from "~/lib/config/catalog";
import type { Changes, ConfigProblem } from "~/lib/config/document";
import { listing } from "~/lib/format";
import { api, type RouterOutputs } from "~/trpc/react";
import { Notice } from "../app/page";
import { Diff } from "./diff";
import { useDraft } from "./draft";

type Edit =
  { kind: "changes"; changes: Changes } | { kind: "text"; text: string };
type Preview = RouterOutputs["config"]["preview"];
type Result = RouterOutputs["config"]["commit"];

/** Ablauf vom Ansehen bis zum Ergebnis, für Formulare und Textansicht. */
export function useApply(options: {
  onDone: () => void;
  onProblems?: (problems: ConfigProblem[]) => void;
  /** Fehler nur über onProblems melden, weil sie dort schon ganz dastehen. */
  quiet?: boolean;
}) {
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
    toast.error(problems[0]?.message ?? "Die Änderung ist ungültig.", {
      description:
        problems.length > 1
          ? `Und ${problems.length - 1} weitere Fehler.`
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
        ? "Gespeichert. Starte Headscale jetzt neu, damit es gilt."
        : "Übernommen. Headscale läuft mit den neuen Einstellungen.",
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
      setShown(preview);
      setEdit(target);
    },
    /** Übernimmt sofort; nur bei riskanten Änderungen kommt erst die Ansicht. */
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
              <DialogTitle>Das ändert sich in der config.yaml</DialogTitle>
              <DialogDescription>
                {!state?.canRestart
                  ? "Die Datei wird gespeichert. Neu starten musst du Headscale danach selbst."
                  : state.file?.upgrade === "needed"
                    ? "Headscale prüft die Datei und startet damit neu. Die bisherige bleibt im Verlauf."
                    : "Headscale prüft die Datei und startet neu. Klappt das nicht, kommt der alte Stand von selbst zurück."}
              </DialogDescription>
            </DialogHeader>
            {shown?.risks.map((risk) => (
              <Notice key={risk} tone="warning">
                {risk}
              </Notice>
            ))}
            {shown && <Diff patch={shown.diff} />}
            <DialogFooter>
              <Button
                variant="outline"
                disabled={applying.isPending}
                onClick={() => setEdit(null)}
              >
                Zurück
              </Button>
              <Button
                disabled={applying.isPending}
                onClick={() => edit && run(edit).catch(() => undefined)}
              >
                {applying.isPending && <Loader2 className="animate-spin" />}
                {applying.isPending ? "Headscale startet neu" : "Übernehmen"}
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
                  ? "Nicht übernommen, der alte Stand läuft wieder"
                  : "Headscale läuft gerade nicht"}
              </DialogTitle>
              <DialogDescription>
                {failure?.outcome === "rolled_back"
                  ? "Headscale kam mit den neuen Einstellungen nicht hoch. Deine Änderungen sind hier noch da, du kannst sie anpassen."
                  : failure?.outcome === "failed" && failure.kept
                    ? "Die config.yaml ist umgestellt, aber Headscale startet noch nicht. Behebe den Fehler und starte es unter „System“ neu."
                    : "Sieh im Protokoll von Headscale nach. Die vorige config.yaml ist wiederhergestellt."}
              </DialogDescription>
            </DialogHeader>
            <pre className="bg-muted max-h-64 overflow-auto rounded-xl p-4 font-mono text-[0.8125rem] whitespace-pre-wrap">
              {failure?.reason}
            </pre>
            <DialogFooter>
              <Button onClick={() => setFailure(null)}>Verstanden</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    ),
  };
}

const nameOf = (key: string) =>
  key === "oidc" ? "Anmeldung entfernen" : (OPTION[key]?.label ?? key);

/** Leiste am unteren Rand, solange es nicht übernommene Änderungen gibt. */
export function DraftBar() {
  const draft = useDraft();
  const keys = Object.keys(draft.changes);
  const { apply, view, busy, loading, dialogs } = useApply({
    onDone: draft.discard,
    onProblems: (problems) =>
      draft.setServerProblems(
        Object.fromEntries(
          problems.flatMap((p) => (p.key ? [[p.key, p.message]] : [])),
        ),
      ),
  });

  const names = [...new Set(keys.map(nameOf))];
  const title =
    names.length > 2 ? `${names.length} Änderungen` : listing(names);
  const edit: Edit = { kind: "changes", changes: draft.changes };

  return (
    <>
      {keys.length > 0 && (
        <div
          role="region"
          aria-label="Offene Änderungen"
          className="animate-in slide-in-from-bottom-6 fade-in fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-[50rem] duration-200 md:right-6 md:bottom-6 md:left-[calc(13.25rem+1.5rem)]"
        >
          <div className="dark:bg-popover dark:ring-border flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-[#1d1a24] p-3 pl-5 text-white shadow-lg dark:ring-1">
            <div className="min-w-0 flex-1 basis-56">
              <p className="font-semibold">
                {busy ? "Headscale startet neu" : title}
              </p>
              <p className="text-sm text-[#c3bfcc]">
                {busy
                  ? "Das dauert einige Sekunden."
                  : draft.state?.canRestart
                    ? "Headscale startet dafür kurz neu. Deine Geräte bleiben verbunden."
                    : "Danach musst du Headscale selbst neu starten."}
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                disabled={busy}
                className="text-[#dedae5] hover:bg-white/10 hover:text-white"
                onClick={draft.discard}
              >
                Verwerfen
              </Button>
              <Button
                variant="ghost"
                disabled={busy || loading}
                className="text-[#dedae5] hover:bg-white/10 hover:text-white"
                onClick={() => view(edit).catch(() => undefined)}
              >
                Ansehen
              </Button>
              <Button
                disabled={busy || loading}
                className="bg-white text-[#1d1a24] hover:bg-white/90"
                onClick={() => apply(edit).catch(() => undefined)}
              >
                {(busy || loading) && <Loader2 className="animate-spin" />}
                Übernehmen
              </Button>
            </div>
          </div>
        </div>
      )}
      {dialogs}
    </>
  );
}
