"use client";

import { useState } from "react";
import { toast } from "sonner";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { api } from "~/trpc/react";
import { FormDialog, FormRow } from "../app/form-dialog";
import { Section } from "../app/page";

export function OwnPassword() {
  const { t } = useI18n();
  const me = api.auth.me.useQuery().data;
  const utils = api.useUtils();
  const change = api.auth.changePassword.useMutation({
    onSuccess: () => {
      toast.success(t("accounts.passwordChanged"));
      return utils.auth.me.invalidate();
    },
  });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ current: "", next: "" });
  return (
    <Section
      title={t("accounts.yourPassword")}
      description={
        me && !me.hasPassword
          ? t("accounts.noPassword")
          : t("accounts.signedInAs", { name: me?.username ?? "" })
      }
      action={
        <Button
          variant="outline"
          onClick={() => {
            setForm({ current: "", next: "" });
            setOpen(true);
          }}
        >
          {me && !me.hasPassword
            ? t("accounts.setPassword")
            : t("accounts.changePassword")}
        </Button>
      }
    >
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={t("accounts.changePassword")}
        submit={t("common.change")}
        disabled={form.next.length < 10}
        onSubmit={() => change.mutateAsync(form)}
      >
        {me?.hasPassword && (
          <FormRow
            label={t("accounts.currentPassword")}
            htmlFor="current-password"
          >
            <Input
              id="current-password"
              type="password"
              autoComplete="current-password"
              value={form.current}
              onChange={(e) => setForm({ ...form, current: e.target.value })}
            />
          </FormRow>
        )}
        <FormRow
          label={t("accounts.newPassword")}
          htmlFor="new-password"
          help={t("common.passwordHint")}
        >
          <Input
            id="new-password"
            type="password"
            autoComplete="new-password"
            value={form.next}
            onChange={(e) => setForm({ ...form, next: e.target.value })}
          />
        </FormRow>
      </FormDialog>
    </Section>
  );
}
