"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { ErrorId } from "./failure";
import { Message } from "./frame";

/** What Next passes to an `error.tsx`. */
export type FailureProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

/** In place of a page that could not be shown. */
export function PageFailure({
  error,
  reset,
  children,
}: FailureProps & {
  /** Further ways out, next to trying again. */
  children?: React.ReactNode;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const queries = useQueryClient();
  const [pending, startTransition] = useTransition();
  const retry = () => {
    // After an update of the UI, the files of the old version are gone.
    if (error.name === "ChunkLoadError") return window.location.reload();
    // "reset" alone only renders again what is already here, and that may be
    // the cause.
    void queries.resetQueries();
    startTransition(() => {
      router.refresh();
      reset();
    });
  };
  return (
    <div role="alert">
      <Message
        title={t("app.crashed")}
        actions={
          <>
            <Button disabled={pending} onClick={retry}>
              {t("failure.retry")}
            </Button>
            {children}
          </>
        }
      >
        <p>{t("app.crashedText")}</p>
        {/* Only errors on the server have a code, which is also in its log. */}
        {error.digest && <ErrorId id={error.digest} />}
      </Message>
    </div>
  );
}
