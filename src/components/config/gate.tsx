"use client";

import { useI18n } from "~/i18n";
import { Skeleton } from "~/components/ui/skeleton";
import { Notice } from "../app/page";
import { useCan } from "../app/viewer";
import { useDraft } from "./draft";

/**
 * Shows the content only once config.yaml has been read, and explains locks.
 */
export function ConfigGate({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const { state, error } = useDraft();
  const can = useCan();
  if (!state)
    return error ? (
      <Notice tone="error">{error}</Notice>
    ) : (
      <div className="space-y-4 pt-2" aria-label={t("config.loading")}>
        <Skeleton className="h-16" />
        <Skeleton className="h-24" />
        <Skeleton className="h-16" />
      </div>
    );
  const { access, file } = state;
  if (access.state === "missing")
    return (
      <Notice tone="warning">
        <p className="font-semibold">{t("config.missing")}</p>
        <p className="text-sm">
          {t("config.missingText", { path: access.path })}
        </p>
      </Notice>
    );
  const broken = file && Object.keys(file.values).length === 0;
  if (!file || broken)
    return (
      <Notice tone="error">
        <p className="font-semibold">{t("config.broken")}</p>
        <p className="text-sm">
          {t("config.brokenText", {
            problem: file?.problems[0]?.message ?? "",
          })}
        </p>
      </Notice>
    );
  return (
    <>
      {access.state === "readonly" && can("admin") && (
        <div className="mb-6">
          <Notice tone="warning">{t("config.readonly")}</Notice>
        </div>
      )}
      {children}
    </>
  );
}
