"use client";

import { Loader2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { labelOf } from "~/lib/config/text";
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
  const i18n = useI18n();
  const { t } = i18n;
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
              {t("config.upgradeView")}
            </Button>
          )
        }
      >
        <p className="font-semibold">{t("config.upgradeTitle")}</p>
        <p className="text-sm">
          {editable
            ? t("config.upgradeText")
            : isAdmin
              ? t("config.upgradeReadonly")
              : t("config.upgradeViewer")}
        </p>
        {problems.length > 0 && (
          <div className="mt-3 text-sm" role="alert">
            <p>{t("config.upgradeFirst")}</p>
            <ul className="my-1 list-disc pl-5">
              {problems.map((p) => (
                <li
                  key={`${p.key} ${p.message}`}
                  className="whitespace-pre-line"
                >
                  {p.key && `${labelOf(p.key, i18n)}: `}
                  {p.message}
                </li>
              ))}
            </ul>
            <Link
              href="/einstellungen/datei"
              className="font-medium underline underline-offset-4"
            >
              {t("config.editText")}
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
  const { t } = useI18n();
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
            {t("config.upgradeYes")}
          </Button>
        }
      >
        <p className="font-semibold">{t("config.upgradeQuestion")}</p>
        <p className="text-sm">{t("config.upgradeQuestionText")}</p>
      </Notice>
    </div>
  );
}
