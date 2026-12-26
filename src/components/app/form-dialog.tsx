"use client";

import { useEffect, useRef, useState } from "react";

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
import { Input } from "~/components/ui/input";
import { Switch } from "~/components/ui/switch";
import { useFieldError } from "~/hooks/use-field-error";
import { explainFailure, markShown, type Problem } from "~/lib/failure";
import { ErrorId, FieldError, SignInAgain } from "./failure";
import { Notice } from "./page";

/**
 * Form in a dialog: closes as soon as saving has succeeded. If it fails,
 * everything that was entered stays, and the reason is at the top.
 */
export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  submit,
  disabled,
  onSubmit,
  progress,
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
  /** How far a longer step has got, while it is running. */
  progress?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Problem | null>(null);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        setError(null);
        onOpenChange(next);
      }}
    >
      <DialogContent className={className}>
        <form
          className="contents"
          onSubmit={async (event) => {
            event.preventDefault();
            event.stopPropagation();
            if (busy) return;
            setBusy(true);
            setError(null);
            try {
              await onSubmit();
              onOpenChange(false);
            } catch (cause) {
              markShown(cause);
              setError(cause as Problem);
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
          {error && <FormError error={error} />}
          {children && <div className="space-y-4">{children}</div>}
          {busy && progress}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setError(null);
                onOpenChange(false);
              }}
            >
              {t("common.cancel")}
            </Button>
            <Button busy={busy} disabled={disabled}>
              {submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Why saving failed, at the top of the form. */
export function FormError({ error }: { error: Problem }) {
  const i18n = useI18n();
  const { text, id, signIn } = explainFailure(error, i18n);
  const box = useRef<HTMLDivElement>(null);
  // In a long form, the button is far away from the top.
  useEffect(() => {
    box.current?.scrollIntoView({ block: "nearest" });
  }, [error]);
  return (
    <div ref={box}>
      <Notice tone="error" action={signIn && <SignInAgain />}>
        <p className="whitespace-pre-line">{text}</p>
        {id && <ErrorId id={id} />}
      </Notice>
    </div>
  );
}

export function FormRow({
  label,
  htmlFor,
  help,
  error,
  children,
}: {
  label: string;
  htmlFor?: string;
  help?: React.ReactNode;
  /** Takes the place of the help text. */
  error?: string | false | null;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="font-medium">
        {label}
      </label>
      {children}
      {error ? (
        <FieldError id={htmlFor && `${htmlFor}-note`}>{error}</FieldError>
      ) : (
        help && (
          <p
            id={htmlFor && `${htmlFor}-note`}
            className="text-muted-foreground text-sm"
          >
            {help}
          </p>
        )
      )}
    </div>
  );
}

/** Row with a text field that is only checked once it has been left. */
export function TextField({
  id,
  label,
  help,
  problem = null,
  onValue,
  ...props
}: {
  id: string;
  label: string;
  help?: React.ReactNode;
  /** What is wrong with the current value. null: nothing, or still empty. */
  problem?: string | null;
  onValue: (value: string) => void;
} & Omit<React.ComponentProps<typeof Input>, "id" | "onChange">) {
  const { error, on } = useFieldError(problem);
  return (
    <FormRow label={label} htmlFor={id} help={help} error={error}>
      <Input
        id={id}
        aria-invalid={error !== null}
        aria-describedby={error || help ? `${id}-note` : undefined}
        {...props}
        {...on}
        onChange={(event) => onValue(event.target.value)}
      />
    </FormRow>
  );
}

/** Row with a switch, for things that are either on or off. */
export function Toggle({
  id,
  label,
  help,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  help?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-6">
      <label htmlFor={id}>
        <span className="font-medium">{label}</span>
        {help && (
          <span className="text-muted-foreground block text-sm">{help}</span>
        )}
      </label>
      <Switch
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
      />
    </div>
  );
}
