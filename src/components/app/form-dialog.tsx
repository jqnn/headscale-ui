"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";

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

/** Formular im Dialog: schließt sich, sobald das Speichern geklappt hat. */
export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  submit,
  disabled,
  onSubmit,
  children,
  className,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: React.ReactNode;
  submit: string;
  disabled?: boolean;
  onSubmit: () => Promise<unknown>;
  children?: React.ReactNode;
  className?: string;
}) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className={className}>
        <form
          className="contents"
          onSubmit={async (event) => {
            event.preventDefault();
            event.stopPropagation();
            setBusy(true);
            try {
              await onSubmit();
              onOpenChange(false);
            } catch {
              // Die Meldung zeigt schon die zentrale Fehlerbehandlung.
            } finally {
              setBusy(false);
            }
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription className={description ? undefined : "sr-only"}>
              {description ?? title}
            </DialogDescription>
          </DialogHeader>
          {children && <div className="space-y-4">{children}</div>}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => onOpenChange(false)}
            >
              {t("common.cancel")}
            </Button>
            <Button disabled={busy || disabled}>
              {busy && <Loader2 className="animate-spin" />}
              {submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function FormRow({
  label,
  htmlFor,
  help,
  children,
}: {
  label: string;
  htmlFor?: string;
  help?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="font-medium">
        {label}
      </label>
      {children}
      {help && <p className="text-muted-foreground text-sm">{help}</p>}
    </div>
  );
}
