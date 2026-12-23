"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { Message } from "./frame";

/** What Next passes to an `error.tsx`. */
export type FailureProps = {
  error: Error & { digest?: string };
  reset: () => void;
};

export function Failure({
  error,
  reset,
  children,
}: FailureProps & {
  /** Further ways out, next to trying again. */
  children?: React.ReactNode;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  // "reset" alone only renders again what the server had sent before.
  const retry = () =>
    startTransition(() => {
      router.refresh();
      reset();
    });
  return (
    <div role="alert">
      <Message
        title={t("app.crashed")}
        actions={
          <>
            <Button disabled={pending} onClick={retry}>
              {t("app.retry")}
            </Button>
            {children}
          </>
        }
      >
        <p>{t("app.crashedText")}</p>
        {/* Only errors on the server have a code, which is also in its log. */}
        {error.digest && <p>{t("app.errorCode", { code: error.digest })}</p>}
      </Message>
    </div>
  );
}
