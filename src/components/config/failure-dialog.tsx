"use client";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";

export type Failure = {
  title: string;
  text: string;
  /** What Headscale says about it. */
  reason?: string;
};

/** Why something did not work, after there is nothing left to choose. */
export function FailureDialog({
  failure,
  onClose,
}: {
  failure: Failure | null;
  onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <Dialog open={failure !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{failure?.title}</DialogTitle>
          <DialogDescription>{failure?.text}</DialogDescription>
        </DialogHeader>
        {failure?.reason && (
          <pre className="bg-muted max-h-64 overflow-auto rounded-xl p-4 font-mono text-[0.8125rem] whitespace-pre-wrap">
            {failure.reason}
          </pre>
        )}
        <DialogFooter>
          <Button onClick={onClose}>{t("config.understood")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
