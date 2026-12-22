"use client";

import { Skeleton } from "~/components/ui/skeleton";
import { Notice } from "../app/page";
import { useDraft } from "./draft";

/** Zeigt den Inhalt erst, wenn die config.yaml gelesen ist, und erklärt Sperren. */
export function ConfigGate({ children }: { children: React.ReactNode }) {
  const { state, error, isAdmin } = useDraft();
  if (!state)
    return error ? (
      <Notice tone="error">{error}</Notice>
    ) : (
      <div className="space-y-4 pt-2" aria-label="Lade Einstellungen">
        <Skeleton className="h-16" />
        <Skeleton className="h-24" />
        <Skeleton className="h-16" />
      </div>
    );
  const { access, file } = state;
  if (access.state === "missing")
    return (
      <Notice tone="warning">
        <p className="font-semibold">Die config.yaml fehlt</p>
        <p className="text-sm">
          Unter {access.path} liegt keine lesbare Datei. Binde den Ordner von
          Headscale ein oder setze HEADSCALE_CONFIG_PATH auf den richtigen Pfad.
        </p>
      </Notice>
    );
  const broken = file && Object.keys(file.values).length === 0;
  if (!file || broken)
    return (
      <Notice tone="error">
        <p className="font-semibold">Die config.yaml ist beschädigt</p>
        <p className="text-sm">
          {file?.problems[0]?.message} Korrigiere sie auf dem Server und lade
          die Seite neu.
        </p>
      </Notice>
    );
  return (
    <>
      {access.state === "readonly" && isAdmin && (
        <div className="mb-6">
          <Notice tone="warning">
            Die config.yaml ist schreibgeschützt. Du kannst alles ansehen, aber
            nichts ändern.
          </Notice>
        </div>
      )}
      {children}
    </>
  );
}
