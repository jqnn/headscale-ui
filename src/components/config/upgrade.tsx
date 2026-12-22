"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import { OPTION } from "~/lib/config/catalog";
import type { ConfigProblem } from "~/lib/config/document";
import { api } from "~/trpc/react";
import { Notice } from "../app/page";
import { useApply } from "./apply";
import { useDraft } from "./draft";

/**
 * Nach dem Update von 0.29: Headscale startet erst mit umgestellter Datei.
 * Bleibt immer eingebunden, damit ein Fehler beim Start noch zu sehen ist,
 * wenn der Hinweis selbst schon verschwunden ist.
 */
export function UpgradeNotice({ needed }: { needed: boolean }) {
  const { editable, isAdmin } = useDraft();
  const [problems, setProblems] = useState<ConfigProblem[]>([]);
  const { view, loading, busy, dialogs } = useApply({
    onDone: () => setProblems([]),
    onProblems: setProblems,
    quiet: true,
  });
  if (!needed) return dialogs;
  return (
    <div className="px-4 pt-4 sm:px-8">
      <Notice
        tone="warning"
        action={
          editable && (
            <Button
              disabled={loading || busy}
              onClick={() => {
                setProblems([]);
                view({ kind: "changes", changes: {} }).catch(() => undefined);
              }}
            >
              {loading && <Loader2 className="animate-spin" />}
              Umstellung ansehen
            </Button>
          )
        }
      >
        <p className="font-semibold">
          Die config.yaml passt noch nicht zu Headscale 0.30
        </p>
        <p className="text-sm">
          {editable
            ? "Headscale startet damit nicht, weil viele Einstellungen jetzt anders heißen. Die Umstellung behält deine Werte und Kommentare."
            : isAdmin
              ? "Headscale startet damit nicht. Zum Umstellen braucht die Oberfläche Schreibrechte auf die Datei."
              : "Headscale startet damit nicht. Ein Admin kann sie hier umstellen."}
        </p>
        {problems.length > 0 && (
          <div className="mt-3 text-sm" role="alert">
            <p>Vorher musst du noch etwas ändern:</p>
            <ul className="my-1 list-disc pl-5">
              {problems.map((p) => (
                <li
                  key={`${p.key} ${p.message}`}
                  className="whitespace-pre-line"
                >
                  {p.key && `${OPTION[p.key]?.label ?? p.key}: `}
                  {p.message}
                </li>
              ))}
            </ul>
            <Link
              href="/einstellungen/datei"
              className="font-medium underline underline-offset-4"
            >
              Als Text bearbeiten
            </Link>
          </div>
        )}
      </Notice>
      {dialogs}
    </div>
  );
}

/** Lässt sich die Version nicht feststellen, hilft nur nachfragen. */
export function UpgradeQuestion() {
  const { isAdmin } = useDraft();
  const utils = api.useUtils();
  const confirm = api.config.confirmUpgrade.useMutation({
    onSuccess: () => utils.invalidate(),
  });
  if (!isAdmin) return null;
  return (
    <div className="mt-2">
      <Notice
        action={
          <Button
            variant="outline"
            disabled={confirm.isPending}
            onClick={() => confirm.mutate()}
          >
            Ja, auf 0.30
          </Button>
        }
      >
        <p className="font-semibold">Hast du Headscale gerade aktualisiert?</p>
        <p className="text-sm">
          Ab Version 0.30 startet es erst wieder, wenn die config.yaml
          umgestellt ist.
        </p>
      </Notice>
    </div>
  );
}
