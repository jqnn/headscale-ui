"use client";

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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import type { HsUser } from "~/lib/headscale-types";
import { isLocalHost } from "~/lib/ip";
import { personName } from "~/lib/nodes";
import { problemWith, USER_NAME } from "~/lib/validate";
import { api } from "~/trpc/react";
import { CodeLine } from "../app/copy-button";
import { FormDialog, FormRow, TextField } from "../app/form-dialog";
import { Notice, Section } from "../app/page";
import { QrCode } from "../app/qr-code";
import { Duration, Rows, validDays } from "../settings/key-parts";

const NEW = "-";
const DEVICES = [1, 2, 3, 5, 10];

export type NewInvite = {
  name: string;
  devices: number;
  link: string;
  expiresAt: Date;
};

export function InviteDialog({
  user,
  users,
  onClose,
  onCreated,
}: {
  /** Preselected. */
  user?: HsUser;
  users: HsUser[];
  onClose: () => void;
  onCreated: (invite: NewInvite) => void;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const utils = api.useUtils();
  const create = api.invites.create.useMutation({
    onSuccess: () =>
      Promise.all([utils.invites.invalidate(), utils.users.invalidate()]),
  });
  const [person, setPerson] = useState(user?.id ?? NEW);
  const [newName, setNewName] = useState("");
  const [devices, setDevices] = useState(3);
  const [days, setDays] = useState("7");
  const existing = users.find((u) => u.id === person);
  const name = newName.trim();
  const problem = problemWith(name, USER_NAME, "errors.userName", i18n);
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={t("invite.invite")}
      description={t("invite.text")}
      submit={t("invite.create")}
      disabled={(!existing && (!name || !!problem)) || !validDays(days)}
      onSubmit={async () => {
        const made = await create.mutateAsync({
          person: existing ? { id: existing.id } : { name },
          devices,
          days: Number(days),
        });
        onCreated({
          ...made,
          devices,
          name: existing ? personName(existing) : name,
        });
      }}
    >
      {users.length > 0 && (
        <FormRow label={t("invite.who")} htmlFor="invite-person">
          <Select value={person} onValueChange={setPerson}>
            <SelectTrigger id="invite-person" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NEW}>{t("invite.newPerson")}</SelectItem>
              {users.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {personName(u)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormRow>
      )}
      {!existing && (
        <TextField
          id="invite-name"
          label={t("common.username")}
          help={t("people.usernameHelp")}
          problem={problem}
          autoFocus
          autoCapitalize="none"
          spellCheck={false}
          value={newName}
          onValue={setNewName}
        />
      )}
      <FormRow label={t("invite.devices")} htmlFor="invite-devices">
        <Select
          value={String(devices)}
          onValueChange={(next) => setDevices(Number(next))}
        >
          <SelectTrigger id="invite-devices" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DEVICES.map((n) => (
              <SelectItem key={n} value={String(n)}>
                {t("common.devices", { n })}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormRow>
      <Duration value={days} onChange={setDays} />
    </FormDialog>
  );
}

/** Shown once: afterwards nobody can look up the link, not even here. */
export function InviteLink({
  invite: { name, devices, link, expiresAt },
  sso,
  onClose,
}: {
  invite: NewInvite;
  /** Whether Headscale signs people in through an identity provider. */
  sso: boolean;
  onClose: () => void;
}) {
  const { t, date } = useI18n();
  const { hostname } = new URL(link);
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="wrap-anywhere">
            {t("invite.for", { name })}
          </DialogTitle>
          <DialogDescription>{t("invite.send", { name })}</DialogDescription>
        </DialogHeader>
        <QrCode text={link} label={t("invite.qr")} className="mx-auto" />
        <CodeLine text={link} label={t("join.copyLink")} />
        <p>{t("invite.valid", { date: date(expiresAt), n: devices, name })}</p>
        {isLocalHost(hostname) && (
          <Notice tone="warning">
            {t("invite.local", { host: hostname })}
          </Notice>
        )}
        {sso && <Notice tone="warning">{t("invite.sso")}</Notice>}
        <DialogFooter>
          <Button onClick={onClose}>{t("common.done")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Links that still work. Without any, there is nothing to say. */
export function Invites() {
  const { t, date, listing } = useI18n();
  const utils = api.useUtils();
  const query = api.invites.list.useQuery(undefined, {
    refetchInterval: 15_000,
  });
  const revoke = api.invites.revoke.useMutation({
    onSuccess: () => utils.invites.invalidate(),
  });
  if (!query.data?.length) return null;
  return (
    <Section title={t("invite.title")} className="mt-6 border-t-0">
      <Rows
        query={query}
        failed={t("failure.invites")}
        empty={null}
        rows={(invites) =>
          invites.map((invite) => ({
            id: invite.id,
            title: invite.personName,
            text: t("invite.state", {
              joined: invite.joined,
              n: invite.devices,
              named: String(invite.names.length > 0),
              names: listing(invite.names),
              date: date(invite.expiresAt),
            }),
            revoke: {
              title: t("invite.revokeAsk", { name: invite.personName }),
              text: t("invite.revokeText"),
              run: () => revoke.mutateAsync({ id: invite.id }),
            },
          }))
        }
      />
    </Section>
  );
}
