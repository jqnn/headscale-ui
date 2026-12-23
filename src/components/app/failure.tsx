"use client";

import { CircleAlert, RotateCw } from "lucide-react";
import { useState } from "react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { basePath } from "~/lib/base-path";
import { explainFailure, type Problem } from "~/lib/failure";
import { CopyButton } from "./copy-button";
import { Notice } from "./page";

/** Problem with an input: an icon and a sentence, never just the color. */
export function FieldError({
  id,
  className,
  children,
}: {
  id?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <p
      id={id}
      role="alert"
      className={`text-destructive flex items-start gap-1.5 text-sm ${className ?? ""}`}
    >
      <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span className="min-w-0 wrap-anywhere whitespace-pre-line">
        {children}
      </span>
    </p>
  );
}

/** Only for errors that nobody expected; the log has the details. */
export function ErrorId({ id }: { id: string }) {
  const { t } = useI18n();
  return (
    <p className="mt-1.5 flex items-center gap-1 text-sm">
      {t("failure.id", { id })}
      <CopyButton
        text={id}
        label={t("failure.copyId")}
        size="icon-sm"
        variant="ghost"
      />
    </p>
  );
}

/**
 * Takes the place of what could not be loaded: what is missing, why, and what
 * can be done about it. Everything around it stays usable.
 */
export function Failure({
  title,
  error,
  onRetry,
}: {
  title: string;
  error: Problem;
  onRetry?: () => Promise<unknown>;
}) {
  const i18n = useI18n();
  const { text, id, signIn } = explainFailure(error, i18n);
  return (
    <Notice
      tone="error"
      action={
        signIn ? (
          <SignInAgain />
        ) : (
          onRetry && <RetryButton onRetry={onRetry} variant="outline" />
        )
      }
    >
      <p className="font-semibold">{title}</p>
      {text !== title && <p className="text-sm whitespace-pre-line">{text}</p>}
      {id && <ErrorId id={id} />}
    </Notice>
  );
}

export function SignInAgain() {
  const { t } = useI18n();
  return (
    <Button asChild variant="outline">
      {/* A full page load, so that nothing of the old session stays behind. */}
      <a href={`${basePath}/login`}>{t("login.title")}</a>
    </Button>
  );
}

export function RetryButton({
  onRetry,
  ...props
}: { onRetry: () => Promise<unknown> } & Omit<
  React.ComponentProps<typeof Button>,
  "children" | "onClick" | "busy"
>) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      {...props}
      type="button"
      busy={busy}
      onClick={async () => {
        setBusy(true);
        await onRetry().catch(() => undefined);
        setBusy(false);
      }}
    >
      <RotateCw />
      {t("failure.retry")}
    </Button>
  );
}
