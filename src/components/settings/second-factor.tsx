"use client";

import { useState } from "react";
import { toast } from "sonner";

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
import { api } from "~/trpc/react";
import { CopyButton } from "../app/copy-button";
import { RetryButton } from "../app/failure";
import { FormDialog, TextField } from "../app/form-dialog";
import { Section } from "../app/page";
import { QrCode } from "../app/qr-code";

/** Only protects signing in with a password; the rest is up to the provider. */
export function SecondFactor() {
  const { t, date } = useI18n();
  const utils = api.useUtils();
  const me = api.auth.me.useQuery();
  const { data: factor, error, refetch } = api.auth.factor.useQuery();
  const done = { onSuccess: () => utils.auth.invalidate() };
  const start = api.auth.startFactor.useMutation();
  const confirm = api.auth.confirmFactor.useMutation();
  const stop = api.auth.stopFactor.useMutation(done);
  const [asking, setAsking] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [form, setForm] = useState({ code: "", password: "" });
  const reset = () => setForm({ code: "", password: "" });

  if (!me.data?.hasPassword) return null;
  const on = factor?.since;
  return (
    <Section
      title={t("factor.title")}
      description={
        on
          ? t("factor.on", { date: date(on), n: factor.recoveryCodes })
          : t("factor.off")
      }
      action={
        !factor && error ? (
          <RetryButton onRetry={refetch} variant="outline" />
        ) : (
          <Button
            variant="outline"
            disabled={!factor}
            busy={start.isPending}
            onClick={() => {
              reset();
              if (on) setAsking(true);
              else start.mutate();
            }}
          >
            {on ? t("factor.turnOff") : t("factor.setUp")}
          </Button>
        )
      }
    >
      {start.data && (
        <FormDialog
          open
          onOpenChange={() => start.reset()}
          title={t("factor.setUpTitle")}
          description={t("factor.scan")}
          submit={t("accounts.enable")}
          disabled={!/^\d{6}$/.test(form.code.trim()) || !form.password}
          onSubmit={async () => {
            const { recoveryCodes } = await confirm.mutateAsync(form);
            setCodes(recoveryCodes);
            await done.onSuccess();
          }}
        >
          <div className="flex flex-wrap items-center gap-5">
            <QrCode text={start.data.uri} label={t("factor.qr")} />
            <div className="min-w-0 flex-1 basis-40 space-y-1.5">
              <p className="text-muted-foreground text-sm">
                {t("factor.byHand")}
              </p>
              <p className="font-mono text-sm wrap-anywhere">
                {start.data.secret.match(/.{4}/g)!.join(" ")}
              </p>
            </div>
          </div>
          <TextField
            id="factor-code"
            label={t("factor.code")}
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            placeholder="123456"
            value={form.code}
            onValue={(code) => setForm({ ...form, code })}
          />
          <Password
            value={form.password}
            onValue={(password) => setForm({ ...form, password })}
          />
        </FormDialog>
      )}
      {codes && <RecoveryCodes codes={codes} onClose={() => setCodes(null)} />}
      {asking && (
        <FormDialog
          open
          onOpenChange={setAsking}
          title={t("factor.turnOffAsk")}
          description={t("factor.turnOffText")}
          submit={t("factor.turnOff")}
          disabled={!form.password}
          onSubmit={async () => {
            await stop.mutateAsync({ password: form.password });
            toast.success(t("factor.turnedOff"));
          }}
        >
          <Password
            value={form.password}
            onValue={(password) => setForm({ ...form, password })}
          />
        </FormDialog>
      )}
    </Section>
  );
}

function Password(props: { value: string; onValue: (next: string) => void }) {
  const { t } = useI18n();
  return (
    <TextField
      id="factor-password"
      label={t("accounts.yourPassword")}
      type="password"
      autoComplete="current-password"
      {...props}
    />
  );
}

/** Shown once: afterwards only the server knows them. */
function RecoveryCodes({
  codes,
  onClose,
}: {
  codes: string[];
  onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("factor.codes")}</DialogTitle>
          <DialogDescription>{t("factor.codesText")}</DialogDescription>
        </DialogHeader>
        <ul className="bg-muted grid grid-cols-2 gap-x-6 gap-y-1.5 rounded-xl px-5 py-4 font-mono">
          {codes.map((code) => (
            <li key={code}>{code}</li>
          ))}
        </ul>
        <DialogFooter>
          <CopyButton
            withText
            text={codes.join("\n")}
            label={t("factor.copy")}
          />
          <Button onClick={onClose}>{t("common.done")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
