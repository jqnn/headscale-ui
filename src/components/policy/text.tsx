"use client";

import { Check } from "lucide-react";
import { useState } from "react";

import { useI18n, type I18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { patchOf } from "~/lib/diff";
import { formatPolicy, parsePolicy } from "~/lib/policy/model";
import { api } from "~/trpc/react";
import { CodeEditor } from "../app/code-editor";
import { FormDialog } from "../app/form-dialog";
import { Notice } from "../app/page";
import { Diff } from "../config/diff";
import { Effect } from "./effect";
import { usePolicy } from "./use-policy";

const example = ({ t }: I18n) => `{
  // ${t("policyText.sampleComment")}
  "groups": {
    "group:${t("policyText.sampleGroup")}": ["mira@"],
  },
  "acls": [
    { "action": "accept", "src": ["group:${t("policyText.sampleGroup")}"], "dst": ["autogroup:self:*"] },
  ],
}
`;

export function PolicyText({ editable }: { editable: boolean }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { text, commit, saving } = usePolicy();
  const [draft, setDraft] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const check = api.policy.check.useMutation();
  const value = draft ?? text;
  const { error } = parsePolicy(value);
  const changed = draft !== null && draft !== text;
  const verdict =
    check.data && check.variables?.text === value ? check.data : null;

  return (
    <div className="space-y-4">
      <p className="text-muted-foreground max-w-[65ch]">
        {t("policyText.text")}
      </p>
      <CodeEditor
        label={t("policyText.label")}
        value={value}
        readOnly={!editable}
        placeholder={example(i18n)}
        errorLine={error?.line}
        onChange={setDraft}
        format={!error && formatPolicy}
      />
      {error && value.trim() && (
        <Notice tone="error">
          {t("policyText.error", {
            line: error.line,
            message: t(`policyErrors.syntax.${error.code}`),
          })}
        </Notice>
      )}
      {verdict &&
        (verdict.ok ? (
          <p className="text-success flex items-center gap-2 font-medium">
            <Check className="size-4" />
            {t("policyText.ok")}
          </p>
        ) : (
          <Notice tone="error">{verdict.message}</Notice>
        ))}
      {editable && (
        <div className="flex flex-wrap gap-2">
          <Button
            busy={saving}
            disabled={!changed || !!error}
            onClick={() => setReviewing(true)}
          >
            {t("file.viewChanges")}
          </Button>
          <Button
            variant="outline"
            busy={check.isPending}
            disabled={!!error || !value.trim()}
            onClick={() => check.mutate({ text: value })}
          >
            {t("policyText.check")}
          </Button>
          {changed && (
            <Button variant="ghost" onClick={() => setDraft(null)}>
              {t("common.discard")}
            </Button>
          )}
        </div>
      )}
      {reviewing && (
        <FormDialog
          open
          onOpenChange={setReviewing}
          title={t("policyText.reviewTitle")}
          submit={t("common.save")}
          className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-3xl"
          onSubmit={async () => {
            await commit(value, t("policyText.saved"), { verbatim: true });
            setDraft(null);
          }}
        >
          <Diff patch={patchOf(text, value)} />
          <Effect next={value} />
        </FormDialog>
      )}
    </div>
  );
}
