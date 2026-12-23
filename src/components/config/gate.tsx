"use client";

import { useI18n } from "~/i18n";
import { Loaded } from "../app/loaded";
import { Notice } from "../app/page";
import { FieldsSkeleton } from "../app/skeletons";
import { useCan } from "../app/viewer";
import { useDraft } from "./draft";

/**
 * Shows the content only once config.yaml has been read, and explains locks.
 */
export function ConfigGate({
  skeleton = <FieldsSkeleton />,
  children,
}: {
  /** If the page does not consist of plain settings. */
  skeleton?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  const { query } = useDraft();
  return (
    <Loaded
      query={query}
      loading={t("config.loading")}
      failed={t("failure.config")}
      skeleton={skeleton}
    >
      {(state) => <Readable state={state}>{children}</Readable>}
    </Loaded>
  );
}

function Readable({
  state,
  children,
}: {
  state: NonNullable<ReturnType<typeof useDraft>["state"]>;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  const can = useCan();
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
