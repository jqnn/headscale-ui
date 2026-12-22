"use client";

import { Check } from "lucide-react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import { parsePolicy } from "~/lib/policy/model";
import { api } from "~/trpc/react";
import { CodeEditor } from "../app/code-editor";
import { Notice } from "../app/page";
import { Effect } from "./effect";
import { usePolicy } from "./use-policy";

const EXAMPLE = `{
  // Personen stehen mit @ am Ende, zum Beispiel "mira@"
  "groups": {
    "group:familie": ["mira@"],
  },
  "acls": [
    { "action": "accept", "src": ["group:familie"], "dst": ["autogroup:self:*"] },
  ],
}
`;

export function PolicyText({ editable }: { editable: boolean }) {
  const { text, commit, saving } = usePolicy();
  const [draft, setDraft] = useState<string | null>(null);
  const check = api.policy.check.useMutation();
  const value = draft ?? text;
  const { error } = parsePolicy(value);
  const changed = draft !== null && draft !== text;
  const verdict =
    check.data && check.variables?.text === value ? check.data : null;

  return (
    <div className="space-y-4">
      <p className="text-muted-foreground max-w-[65ch]">
        So liest Headscale deine Regeln: JSON mit Kommentaren. Hier kannst du
        auch einstellen, was die anderen Ansichten nicht zeigen.
      </p>
      <CodeEditor
        label="Zugriffsregeln"
        value={value}
        readOnly={!editable}
        placeholder={EXAMPLE}
        errorLine={error?.line}
        onChange={setDraft}
      />
      {error && value.trim() && (
        <Notice tone="error">
          Zeile {error.line}: {error.message}.
        </Notice>
      )}
      {verdict &&
        (verdict.ok ? (
          <p className="text-success flex items-center gap-2 font-medium">
            <Check className="size-4" />
            Headscale nimmt diese Regeln an.
          </p>
        ) : (
          <Notice tone="error">{verdict.message}</Notice>
        ))}
      {changed && !error && <Effect next={value} />}
      {editable && (
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={!changed || !!error || saving}
            onClick={() =>
              commit(value, "Regeln gespeichert.", { verbatim: true }).then(
                () => setDraft(null),
                () => undefined,
              )
            }
          >
            Speichern
          </Button>
          <Button
            variant="outline"
            disabled={!!error || check.isPending || !value.trim()}
            onClick={() => check.mutate({ text: value })}
          >
            Prüfen
          </Button>
          {changed && (
            <Button variant="ghost" onClick={() => setDraft(null)}>
              Verwerfen
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
