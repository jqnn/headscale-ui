"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import { OPTION } from "~/lib/config/catalog";
import { listing } from "~/lib/format";
import { CodeEditor } from "../app/code-editor";
import { Notice, Page, PageHeader } from "../app/page";
import { useApply } from "../config/apply";
import { useDraft } from "../config/draft";
import { ConfigGate } from "../config/gate";
import { BACK } from "./section-page";

export function FilePage() {
  return (
    <Page wide>
      <PageHeader
        back={BACK}
        title="config.yaml bearbeiten"
        description="Passwörter und Secrets sind verdeckt. Lass die Platzhalter stehen, dann bleiben sie unverändert."
      />
      <ConfigGate>
        <Editor />
      </ConfigGate>
    </Page>
  );
}

function Editor() {
  const { state, editable, changes } = useDraft();
  const file = state!.file!;
  const [draft, setDraft] = useState<string | null>(null);
  const { view, busy, loading, dialogs } = useApply({
    onDone: () => setDraft(null),
  });
  const changed = draft !== null && draft !== file.text;
  const pending = Object.keys(changes).length > 0;
  return (
    <div className="space-y-4">
      {file.problems.map((p) => (
        <Notice key={p.message} tone="error">
          {p.key && `${OPTION[p.key]?.label ?? p.key}: `}
          {p.message}
        </Notice>
      ))}
      {file.unknown.length > 0 && (
        <Notice tone="warning">
          {listing(file.unknown)}{" "}
          {file.unknown.length === 1 ? "kennt" : "kennen"} diese Oberfläche
          nicht. Vielleicht ein Tippfehler oder eine Einstellung aus einer
          anderen Version.
          {state!.generation === "0.30" &&
            " Headscale 0.30 startet damit nicht."}
        </Notice>
      )}
      {pending && (
        <Notice tone="warning">
          Du hast auf anderen Seiten Änderungen, die noch nicht übernommen sind.
          Übernimm oder verwirf sie zuerst.
        </Notice>
      )}
      <CodeEditor
        label="config.yaml"
        value={draft ?? file.text}
        readOnly={!editable || pending}
        onChange={setDraft}
      />
      {editable && (
        <div className="flex gap-2">
          <Button
            disabled={!changed || busy || loading || pending}
            onClick={() =>
              view({ kind: "text", text: draft! }).catch(() => undefined)
            }
          >
            {(busy || loading) && <Loader2 className="animate-spin" />}
            Änderungen ansehen
          </Button>
          {changed && (
            <Button variant="ghost" onClick={() => setDraft(null)}>
              Verwerfen
            </Button>
          )}
        </div>
      )}
      {dialogs}
    </div>
  );
}
