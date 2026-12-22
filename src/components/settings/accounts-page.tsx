"use client";

import { MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Skeleton } from "~/components/ui/skeleton";
import { Switch } from "~/components/ui/switch";
import { HIDDEN } from "~/lib/config/document";

import { api, type RouterOutputs } from "~/trpc/react";
import { Avatar } from "../app/avatar";
import { Confirm } from "../app/confirm";
import { CodeLine } from "../app/copy-button";
import { FormDialog, FormRow } from "../app/form-dialog";
import { Page, PageHeader, Section } from "../app/page";
import { useDraft } from "../config/draft";
import { BACK } from "./section-page";

type Account = RouterOutputs["auth"]["accounts"][number];

export function AccountsPage() {
  const { t } = useI18n();
  const { isAdmin } = useDraft();
  return (
    <Page>
      <PageHeader
        back={BACK}
        title={t("accounts.title")}
        description={t("accounts.text")}
      />
      <OwnPassword />
      {isAdmin && (
        <>
          <Accounts />
          <Sso />
          <Connection />
        </>
      )}
    </Page>
  );
}

function OwnPassword() {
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

function Accounts() {
  const { t, ago } = useI18n();
  const utils = api.useUtils();
  const me = api.auth.me.useQuery().data;
  const query = api.auth.accounts.useQuery();
  const remove = api.auth.deleteAccount.useMutation({
    onSuccess: () => utils.auth.accounts.invalidate(),
  });
  const [editing, setEditing] = useState<Account | "new" | null>(null);
  const [removing, setRemoving] = useState<Account | null>(null);
  return (
    <Section
      title={t("accounts.accounts")}
      action={
        <Button variant="outline" onClick={() => setEditing("new")}>
          <Plus />
          {t("accounts.add")}
        </Button>
      }
    >
      {!query.data && <Skeleton className="h-14" />}
      <ul className="divide-y">
        {query.data?.map((a) => (
          <li key={a.id} className="flex items-center gap-4 py-3">
            <Avatar name={a.username} />
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {a.username}
                {a.id === me?.id && (
                  <span className="text-muted-foreground">
                    {" "}
                    {t("accounts.you")}
                  </span>
                )}
              </p>
              <p className="text-muted-foreground text-sm">
                {[
                  a.role === "admin"
                    ? t("accounts.mayEdit")
                    : t("accounts.mayView"),
                  a.email,
                  a.lastLoginAt
                    ? t("accounts.lastLogin", { when: ago(a.lastLoginAt) })
                    : t("accounts.neverLoggedIn"),
                ]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("common.editItem", { name: a.username })}
                >
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setEditing(a)}>
                  <Pencil />
                  {t("common.change")}
                </DropdownMenuItem>
                {a.id !== me?.id && (
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => setRemoving(a)}
                  >
                    <Trash2 />
                    {t("common.remove")}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        ))}
      </ul>
      {editing && (
        <AccountDialog
          account={editing === "new" ? null : editing}
          own={editing !== "new" && editing.id === me?.id}
          onClose={() => setEditing(null)}
        />
      )}
      <Confirm
        open={removing !== null}
        onOpenChange={() => setRemoving(null)}
        title={t("accounts.removeAsk", { name: removing?.username ?? "" })}
        confirm={t("common.remove")}
        destructive
        onConfirm={async () => {
          if (removing) await remove.mutateAsync({ id: removing.id });
        }}
      >
        {t("accounts.removeText")}
      </Confirm>
    </Section>
  );
}

function AccountDialog({
  account,
  own,
  onClose,
}: {
  account: Account | null;
  own: boolean;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const utils = api.useUtils();
  const done = { onSuccess: () => utils.auth.accounts.invalidate() };
  const create = api.auth.createAccount.useMutation(done);
  const update = api.auth.updateAccount.useMutation(done);
  const [username, setUsername] = useState(account?.username ?? "");
  const [email, setEmail] = useState(account?.email ?? "");
  const [role, setRole] = useState(
    account?.role === "admin" ? "admin" : "viewer",
  );
  const [password, setPassword] = useState("");
  const data = {
    email: email.trim() || null,
    role: role as "admin" | "viewer",
    password: password || null,
  };
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={
        account
          ? t("accounts.changeAccount", { name: account.username })
          : t("accounts.add")
      }
      submit={account ? t("common.save") : t("common.create")}
      disabled={
        !username.trim() ||
        (password !== "" && password.length < 10) ||
        (!account && !password && !email.trim())
      }
      onSubmit={() =>
        account
          ? update.mutateAsync({ id: account.id, ...data })
          : create.mutateAsync({ username, ...data })
      }
    >
      {!account && (
        <FormRow label={t("common.username")} htmlFor="account-name">
          <Input
            id="account-name"
            autoFocus
            autoCapitalize="none"
            autoComplete="off"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </FormRow>
      )}
      <FormRow label={t("accounts.role")} htmlFor="account-role">
        <Select value={role} onValueChange={setRole} disabled={own}>
          <SelectTrigger id="account-role" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="viewer">{t("accounts.mayView")}</SelectItem>
            <SelectItem value="admin">{t("accounts.mayEdit")}</SelectItem>
          </SelectContent>
        </Select>
      </FormRow>
      {!own && (
        <FormRow
          label={account ? t("accounts.newPassword") : t("common.password")}
          htmlFor="account-password"
          help={
            account ? t("accounts.keepPassword") : t("accounts.passwordHelp")
          }
        >
          <Input
            id="account-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </FormRow>
      )}
      <FormRow
        label={t("accounts.email")}
        htmlFor="account-email"
        help={t("accounts.emailHelp")}
      >
        <Input
          id="account-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </FormRow>
    </FormDialog>
  );
}

function Sso() {
  const { t } = useI18n();
  const query = api.auth.sso.useQuery();
  const utils = api.useUtils();
  const save = api.auth.saveSso.useMutation({
    onSuccess: () => utils.auth.sso.invalidate(),
  });
  const [open, setOpen] = useState(false);
  const sso = query.data;
  if (!sso) return <Section title={t("nav.oidc")} />;
  const settings = {
    useHeadscale: sso.useHeadscale,
    issuer: sso.issuer,
    clientId: sso.clientId,
    clientSecret: sso.clientSecret,
  };
  return (
    <Section
      title={<label htmlFor="sso-on">{t("nav.oidc")}</label>}
      description={t("accounts.ssoText")}
      action={
        <Switch
          id="sso-on"
          checked={sso.enabled}
          disabled={save.isPending}
          onCheckedChange={(on) =>
            on ? setOpen(true) : save.mutate({ ...settings, enabled: false })
          }
        />
      }
    >
      {sso.enabled && (
        <div className="flex flex-wrap items-center gap-4">
          <p className="flex-1">
            {sso.ready
              ? sso.useHeadscale
                ? t("accounts.ssoShared")
                : t("accounts.ssoOwn", { issuer: sso.issuer })
              : t("accounts.ssoIncomplete")}
          </p>
          <Button variant="outline" onClick={() => setOpen(true)}>
            {t("common.change")}
          </Button>
        </div>
      )}
      {open && (
        <SsoDialog
          initial={settings}
          redirectUri={sso.redirectUri}
          onClose={() => setOpen(false)}
          onSave={(next) => save.mutateAsync({ ...next, enabled: true })}
        />
      )}
    </Section>
  );
}

type SsoSettings = {
  useHeadscale: boolean;
  issuer: string;
  clientId: string;
  clientSecret: string;
};

function SsoDialog({
  initial,
  redirectUri,
  onClose,
  onSave,
}: {
  initial: SsoSettings;
  redirectUri: string;
  onClose: () => void;
  onSave: (next: SsoSettings) => Promise<unknown>;
}) {
  const { t } = useI18n();
  const draft = useDraft();
  const available =
    !!draft.get<string>("oidc.issuer") && !draft.isChanged("oidc.issuer");
  const [form, setForm] = useState({
    ...initial,
    useHeadscale: initial.useHeadscale && available,
  });
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={t("nav.oidc")}
      description={t("accounts.ssoRedirect")}
      submit={t("accounts.enable")}
      disabled={
        !form.useHeadscale &&
        !(form.issuer && form.clientId && form.clientSecret)
      }
      onSubmit={() => onSave(form)}
    >
      <CodeLine text={redirectUri} label={t("common.copyAddress")} />
      <div className="flex items-start justify-between gap-6">
        <label htmlFor="sso-shared">
          {t("accounts.ssoUseShared")}
          {!available && (
            <span className="text-muted-foreground block text-sm">
              {t("accounts.ssoNone")}
            </span>
          )}
        </label>
        <Switch
          id="sso-shared"
          checked={form.useHeadscale}
          disabled={!available}
          onCheckedChange={(useHeadscale) => setForm({ ...form, useHeadscale })}
        />
      </div>
      {!form.useHeadscale && (
        <>
          <FormRow label={t("accounts.issuer")} htmlFor="sso-issuer">
            <Input
              id="sso-issuer"
              type="url"
              placeholder="https://login.example.com"
              value={form.issuer}
              onChange={(e) => setForm({ ...form, issuer: e.target.value })}
            />
          </FormRow>
          <FormRow label={t("accounts.clientId")} htmlFor="sso-client">
            <Input
              id="sso-client"
              value={form.clientId}
              onChange={(e) => setForm({ ...form, clientId: e.target.value })}
            />
          </FormRow>
          <FormRow
            label={t("accounts.clientSecret")}
            htmlFor="sso-secret"
            help={initial.clientSecret ? t("accounts.keepPassword") : undefined}
          >
            <Input
              id="sso-secret"
              type="password"
              autoComplete="new-password"
              value={form.clientSecret === HIDDEN ? "" : form.clientSecret}
              onChange={(e) =>
                setForm({
                  ...form,
                  clientSecret: e.target.value || initial.clientSecret,
                })
              }
            />
          </FormRow>
        </>
      )}
    </FormDialog>
  );
}

function Connection() {
  const { t, date } = useI18n();
  const utils = api.useUtils();
  const status = api.status.get.useQuery().data;
  const renew = api.keys.renewOwn.useMutation({
    onSuccess: ({ oldRevoked }) => {
      toast.success(
        oldRevoked
          ? t("accounts.keyRenewed")
          : t("accounts.keyRenewedOldStays"),
      );
      return utils.invalidate();
    },
  });
  const connect = api.setup.connect.useMutation({
    onSuccess: () => {
      toast.success(t("accounts.connectionSaved"));
      return utils.invalidate();
    },
  });
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  if (!status) return null;
  return (
    <Section
      title={t("accounts.connection")}
      description={
        status.keyFromEnv
          ? t("accounts.keyFromEnv")
          : status.online && status.keyExpiry
            ? t("accounts.keyUntil", { date: date(status.keyExpiry) })
            : undefined
      }
    >
      <p className="mb-4 break-all">{status.url}</p>
      <div className="flex flex-wrap gap-2">
        {!status.keyFromEnv && (
          <Button
            variant="outline"
            disabled={!status.online || renew.isPending}
            onClick={() => renew.mutate()}
          >
            {t("accounts.renewKey")}
          </Button>
        )}
        <Button
          variant="outline"
          onClick={() => {
            setUrl(status.url ?? "");
            setApiKey("");
            setOpen(true);
          }}
        >
          {t("accounts.changeConnection")}
        </Button>
      </div>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={t("accounts.changeConnection")}
        submit={t("setup.connect")}
        disabled={!url || (!apiKey && !status.canCheck)}
        onSubmit={() =>
          connect.mutateAsync({ url, apiKey: apiKey || undefined })
        }
      >
        <FormRow label={t("setup.url")} htmlFor="connection-url">
          <Input
            id="connection-url"
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </FormRow>
        <FormRow
          label={t("accounts.apiKey")}
          htmlFor="connection-key"
          help={status.canCheck ? t("accounts.apiKeyHelp") : undefined}
        >
          <Input
            id="connection-key"
            type="password"
            autoComplete="off"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
          />
        </FormRow>
      </FormDialog>
    </Section>
  );
}
