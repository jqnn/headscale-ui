"use client";

import { MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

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
import { ago, date } from "~/lib/format";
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
  const { isAdmin } = useDraft();
  return (
    <Page>
      <PageHeader
        back={BACK}
        title="Zugang"
        description="Wer diese Oberfläche öffnen darf. Mit den Personen im Netz hat das nichts zu tun."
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
  const me = api.auth.me.useQuery().data;
  const utils = api.useUtils();
  const change = api.auth.changePassword.useMutation({
    onSuccess: () => {
      toast.success("Passwort geändert. Andere Geräte sind jetzt abgemeldet.");
      return utils.auth.me.invalidate();
    },
  });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ current: "", next: "" });
  return (
    <Section
      title="Dein Passwort"
      description={
        me && !me.hasPassword
          ? "Du meldest dich über den Identity Provider an. Mit einem Passwort kommst du auch herein, wenn der ausfällt."
          : `Du bist als ${me?.username ?? ""} angemeldet.`
      }
      action={
        <Button
          variant="outline"
          onClick={() => {
            setForm({ current: "", next: "" });
            setOpen(true);
          }}
        >
          {me && !me.hasPassword ? "Passwort setzen" : "Passwort ändern"}
        </Button>
      }
    >
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Passwort ändern"
        submit="Ändern"
        disabled={form.next.length < 10}
        onSubmit={() => change.mutateAsync(form)}
      >
        {me?.hasPassword && (
          <FormRow label="Bisheriges Passwort" htmlFor="current-password">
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
          label="Neues Passwort"
          htmlFor="new-password"
          help="Mindestens 10 Zeichen."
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
      title="Konten"
      action={
        <Button variant="outline" onClick={() => setEditing("new")}>
          <Plus />
          Konto anlegen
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
                  <span className="text-muted-foreground"> (du)</span>
                )}
              </p>
              <p className="text-muted-foreground text-sm">
                {[
                  a.role === "admin" ? "Darf alles ändern" : "Darf nur ansehen",
                  a.email,
                  a.lastLoginAt
                    ? `zuletzt angemeldet ${ago(a.lastLoginAt)}`
                    : "noch nie angemeldet",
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
                  aria-label={`${a.username} bearbeiten`}
                >
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => setEditing(a)}>
                  <Pencil />
                  Ändern
                </DropdownMenuItem>
                {a.id !== me?.id && (
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => setRemoving(a)}
                  >
                    <Trash2 />
                    Entfernen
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
        title={`Konto ${removing?.username ?? ""} entfernen?`}
        confirm="Entfernen"
        destructive
        onConfirm={async () => {
          if (removing) await remove.mutateAsync({ id: removing.id });
        }}
      >
        Das Konto wird sofort abgemeldet. Geräte und Personen im Netz bleiben.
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
      title={account ? `Konto ${account.username} ändern` : "Konto anlegen"}
      submit={account ? "Speichern" : "Anlegen"}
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
        <FormRow label="Benutzername" htmlFor="account-name">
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
      <FormRow label="Rechte" htmlFor="account-role">
        <Select value={role} onValueChange={setRole} disabled={own}>
          <SelectTrigger id="account-role" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="viewer">Darf nur ansehen</SelectItem>
            <SelectItem value="admin">Darf alles ändern</SelectItem>
          </SelectContent>
        </Select>
      </FormRow>
      {!own && (
        <FormRow
          label={account ? "Neues Passwort" : "Passwort"}
          htmlFor="account-password"
          help={
            account
              ? "Leer lässt das bisherige gelten."
              : "Mindestens 10 Zeichen. Kann leer bleiben, wenn sich das Konto nur über den Identity Provider anmeldet."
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
        label="E-Mail"
        htmlFor="account-email"
        help="Nötig für die Anmeldung über den Identity Provider."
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
  const query = api.auth.sso.useQuery();
  const utils = api.useUtils();
  const save = api.auth.saveSso.useMutation({
    onSuccess: () => utils.auth.sso.invalidate(),
  });
  const [open, setOpen] = useState(false);
  const sso = query.data;
  if (!sso) return <Section title="Anmeldung über Identity Provider" />;
  const settings = {
    useHeadscale: sso.useHeadscale,
    issuer: sso.issuer,
    clientId: sso.clientId,
    clientSecret: sso.clientSecret,
  };
  return (
    <Section
      title={<label htmlFor="sso-on">Anmeldung über Identity Provider</label>}
      description="Konten mit hinterlegter E-Mail-Adresse melden sich hier ohne Passwort an."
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
                ? "Benutzt denselben Anbieter wie Headscale."
                : `Benutzt ${sso.issuer}.`
              : "Der Anbieter ist nicht vollständig eingerichtet. Anmelden geht zurzeit nur mit Passwort."}
          </p>
          <Button variant="outline" onClick={() => setOpen(true)}>
            Ändern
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
      title="Anmeldung über Identity Provider"
      description="Trage zuerst diese Weiterleitungsadresse bei deinem Anbieter ein."
      submit="Einschalten"
      disabled={
        !form.useHeadscale &&
        !(form.issuer && form.clientId && form.clientSecret)
      }
      onSubmit={() => onSave(form)}
    >
      <CodeLine text={redirectUri} label="Adresse kopieren" />
      <div className="flex items-start justify-between gap-6">
        <label htmlFor="sso-shared">
          Denselben Anbieter wie Headscale benutzen
          {!available && (
            <span className="text-muted-foreground block text-sm">
              In Headscale ist noch keiner eingerichtet.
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
          <FormRow label="Adresse des Anbieters" htmlFor="sso-issuer">
            <Input
              id="sso-issuer"
              type="url"
              placeholder="https://login.example.com"
              value={form.issuer}
              onChange={(e) => setForm({ ...form, issuer: e.target.value })}
            />
          </FormRow>
          <FormRow label="Client-ID" htmlFor="sso-client">
            <Input
              id="sso-client"
              value={form.clientId}
              onChange={(e) => setForm({ ...form, clientId: e.target.value })}
            />
          </FormRow>
          <FormRow
            label="Client-Secret"
            htmlFor="sso-secret"
            help={
              initial.clientSecret
                ? "Leer lässt das bisherige gelten."
                : undefined
            }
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
  const utils = api.useUtils();
  const status = api.status.get.useQuery().data;
  const renew = api.keys.renewOwn.useMutation({
    onSuccess: ({ oldRevoked }) => {
      toast.success(
        oldRevoked
          ? "Neuer API-Schlüssel ist aktiv, der alte ist gesperrt."
          : "Neuer API-Schlüssel ist aktiv. Der alte ließ sich nicht sperren und bleibt bis zum Ablauf gültig.",
      );
      return utils.invalidate();
    },
  });
  const connect = api.setup.connect.useMutation({
    onSuccess: () => {
      toast.success("Verbindung gespeichert.");
      return utils.invalidate();
    },
  });
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  if (!status) return null;
  return (
    <Section
      title="Verbindung zu Headscale"
      description={
        status.keyFromEnv
          ? "Der API-Schlüssel kommt aus der Umgebungsvariable HEADSCALE_API_KEY."
          : status.online && status.keyExpiry
            ? `Der API-Schlüssel gilt bis ${date(status.keyExpiry)}.`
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
            Schlüssel erneuern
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
          Verbindung ändern
        </Button>
      </div>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Verbindung ändern"
        submit="Verbinden"
        disabled={!url || (!apiKey && !status.canCheck)}
        onSubmit={() =>
          connect.mutateAsync({ url, apiKey: apiKey || undefined })
        }
      >
        <FormRow label="Adresse von Headscale" htmlFor="connection-url">
          <Input
            id="connection-url"
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </FormRow>
        <FormRow
          label="API-Schlüssel"
          htmlFor="connection-key"
          help={
            status.canCheck
              ? "Leer lässt die Oberfläche selbst einen erstellen."
              : undefined
          }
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
