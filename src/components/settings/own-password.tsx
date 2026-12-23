"use client";

import { useState } from "react";
import { toast } from "sonner";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { isPassword, problemWith } from "~/lib/validate";
import { api } from "~/trpc/react";
import { RetryButton } from "../app/failure";
import { FormDialog, TextField } from "../app/form-dialog";
import { Section } from "../app/page";
import { useViewer } from "../app/viewer";

export function OwnPassword() {
  const i18n = useI18n();
  const { t } = i18n;
  const viewer = useViewer();
  const { data: me, error, refetch } = api.auth.me.useQuery();
  const utils = api.useUtils();
  const change = api.auth.changePassword.useMutation({
    onSuccess: () => {
      toast.success(t("accounts.passwordChanged"));
      return utils.auth.me.invalidate();
    },
  });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ current: "", next: "" });
  const problem = problemWith(
    form.next,
    isPassword,
    "errors.passwordShort",
    i18n,
  );
  return (
    <Section
      title={t("accounts.yourPassword")}
      description={
        me && !me.hasPassword
          ? t("accounts.noPassword")
          : t("accounts.signedInAs", { name: viewer.username })
      }
      action={
        !me && error ? (
          <RetryButton onRetry={refetch} variant="outline" />
        ) : (
          <Button
            variant="outline"
            // Whether the old password is needed depends on the account.
            disabled={!me}
            onClick={() => {
              setForm({ current: "", next: "" });
              setOpen(true);
            }}
          >
            {me && !me.hasPassword
              ? t("accounts.setPassword")
              : t("accounts.changePassword")}
          </Button>
        )
      }
    >
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={t("accounts.changePassword")}
        submit={t("common.change")}
        disabled={!form.next || !!problem}
        onSubmit={() => change.mutateAsync(form)}
      >
        {me?.hasPassword && (
          <TextField
            id="current-password"
            label={t("accounts.currentPassword")}
            type="password"
            autoComplete="current-password"
            value={form.current}
            onValue={(current) => setForm({ ...form, current })}
          />
        )}
        <TextField
          id="new-password"
          label={t("accounts.newPassword")}
          help={t("common.passwordHint")}
          problem={problem}
          type="password"
          autoComplete="new-password"
          value={form.next}
          onValue={(next) => setForm({ ...form, next })}
        />
      </FormDialog>
    </Section>
  );
}
