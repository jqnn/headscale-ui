"use client";

import Link from "next/link";
import { useState } from "react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { labelOf } from "~/lib/config/text";
import type { ConfigProblem } from "~/lib/config/document";
import { atLeast } from "~/lib/headscale-types";
import { api } from "~/trpc/react";
import { useCan } from "../app/viewer";
import { Notice } from "../app/page";
import { useApply } from "./apply";
import { useDraft } from "./draft";

/**
 * After an update: Headscale only starts once the file is converted.
 * Always stays mounted, so that an error during startup is still visible when
 * the notice itself is already gone.
 */
export function UpgradeNotice({ needed }: { needed: boolean }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { editable, generation } = useDraft();
  const can = useCan();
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
              busy={loading || busy}
              onClick={() => {
                setProblems([]);
                view({ kind: "changes", changes: {} }).catch(() => undefined);
              }}
            >
              {t("config.upgradeView")}
            </Button>
          )
        }
      >
        <p className="font-semibold">
          {t("config.upgradeTitle", { version: generation })}
        </p>
        <p className="text-sm">
          {editable
            ? t("config.upgradeText")
            : can("admin")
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
              href="/settings/file"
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

/** If the version cannot be determined, asking is the only option. */
export function UpgradeQuestion() {
  const { t } = useI18n();
  const { generation } = useDraft();
  const can = useCan();
  const utils = api.useUtils();
  const confirm = api.config.confirmUpgrade.useMutation({
    onSuccess: () => utils.invalidate(),
  });
  if (!can("admin")) return null;
  const newer = (["0.29", "0.30"] as const).filter(
    (version) => !atLeast(generation, version),
  );
  return (
    <div className="mt-2">
      <Notice
        action={
          <div className="flex gap-2">
            {newer.map((version) => (
              <Button
                key={version}
                variant="outline"
                busy={
                  confirm.isPending && confirm.variables.version === version
                }
                disabled={confirm.isPending}
                onClick={() => confirm.mutate({ version })}
              >
                {t("config.upgradeYes", { version })}
              </Button>
            ))}
          </div>
        }
      >
        <p className="font-semibold">{t("config.upgradeQuestion")}</p>
        <p className="text-sm">{t("config.upgradeQuestionText")}</p>
      </Notice>
    </div>
  );
}
