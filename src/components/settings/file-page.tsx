"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { labelOf } from "~/lib/config/text";

import { CodeEditor } from "../app/code-editor";
import { Notice, Page, PageHeader } from "../app/page";
import { useApply } from "../config/apply";
import { useDraft } from "../config/draft";
import { ConfigGate } from "../config/gate";
import { BACK } from "./section-page";

export function FilePage() {
  const { t } = useI18n();
  return (
    <Page wide>
      <PageHeader
        back={BACK}
        title={t("nav.file")}
        description={t("file.text")}
      />
      <ConfigGate>
        <Editor />
      </ConfigGate>
    </Page>
  );
}

function Editor() {
  const i18n = useI18n();
  const { t, listing } = i18n;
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
          {p.key && `${labelOf(p.key, i18n)}: `}
          {p.message}
        </Notice>
      ))}
      {file.unknown.length > 0 && (
        <Notice tone="warning">
          {t("file.unknown", {
            names: listing(file.unknown),
            n: file.unknown.length,
            strict: String(state!.generation === "0.30"),
          })}
        </Notice>
      )}
      {pending && <Notice tone="warning">{t("file.pending")}</Notice>}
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
            {t("file.viewChanges")}
          </Button>
          {changed && (
            <Button variant="ghost" onClick={() => setDraft(null)}>
              {t("common.discard")}
            </Button>
          )}
        </div>
      )}
      {dialogs}
    </div>
  );
}
