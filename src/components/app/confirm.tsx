"use client";

import { useState } from "react";

import { useI18n } from "~/i18n";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "~/components/ui/alert-dialog";
import { Button } from "~/components/ui/button";
import { markShown, type Problem } from "~/lib/failure";
import { FormError } from "./form-dialog";

type Props = {
  title: string;
  children?: React.ReactNode;
  confirm: string;
  destructive?: boolean;
  onConfirm: () => Promise<unknown>;
  /** How far a longer step has got, while it is running. */
  progress?: React.ReactNode;
};

/** Confirmation before steps that cannot be undone. */
export function Confirm({
  open,
  onOpenChange,
  ...props
}: Props & { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Problem | null>(null);
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        setError(null);
        onOpenChange(next);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{props.title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div>{props.children}</div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && <FormError error={error} />}
        {busy && props.progress}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>
            {t("common.cancel")}
          </AlertDialogCancel>
          <Button
            variant={props.destructive ? "destructive" : "default"}
            className={
              props.destructive
                ? "bg-destructive hover:bg-destructive/85 text-white dark:text-[#2b0a1c]"
                : undefined
            }
            busy={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await props.onConfirm();
                onOpenChange(false);
              } catch (cause) {
                markShown(cause);
                setError(cause as Problem);
              } finally {
                setBusy(false);
              }
            }}
          >
            {props.confirm}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
