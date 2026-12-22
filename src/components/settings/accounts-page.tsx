"use client";

import { Crown, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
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
import { personName } from "~/lib/nodes";
import { assignable, type Role } from "~/lib/roles";

import { api, type RouterOutputs } from "~/trpc/react";
import { Avatar } from "../app/avatar";
import { Confirm } from "../app/confirm";
import { FormDialog, FormRow } from "../app/form-dialog";
import { Page, PageHeader, Section } from "../app/page";
import { useCan, useViewer } from "../app/viewer";
import { OwnPassword } from "./own-password";
import { RoleSelect } from "./role-select";
import { BACK } from "./section-page";
import { Sso } from "./sso";

type Account = RouterOutputs["auth"]["accounts"][number];

export function AccountsPage() {
  const { t } = useI18n();
  const can = useCan();
  return (
    <Page>
      <PageHeader
        back={BACK}
        title={t("accounts.title")}
        description={t("accounts.text")}
      />
      <OwnPassword />
      {(can("accounts") || can("audit")) && <Accounts />}
      {can("admin") && (
        <>
          <Sso />
          <Pictures />
          <Connection />
        </>
      )}
    </Page>
  );
}

function Accounts() {
  const { t, ago } = useI18n();
  const utils = api.useUtils();
  const me = useViewer();
  const can = useCan();
  const query = api.auth.accounts.useQuery();
  const remove = api.auth.deleteAccount.useMutation({
    onSuccess: () => utils.auth.accounts.invalidate(),
  });
  const handOver = api.auth.transferOwnership.useMutation();
  const [editing, setEditing] = useState<Account | "new" | null>(null);
  const [removing, setRemoving] = useState<Account | null>(null);
  const [heir, setHeir] = useState<Account | null>(null);
  return (
    <Section
      title={t("accounts.accounts")}
      action={
        can("accounts") && (
          <Button variant="outline" onClick={() => setEditing("new")}>
            <Plus />
            {t("accounts.add")}
          </Button>
        )
      }
    >
      {!query.data && <Skeleton className="h-14" />}
      <ul className="divide-y">
        {query.data?.map((a) => (
          <li key={a.id} className="flex items-center gap-4 py-3">
            <Avatar name={a.name ?? a.username} src={a.picture} />
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {a.username}
                {a.id === me.id && (
                  <span className="text-muted-foreground">
                    {" "}
                    {t("accounts.you")}
                  </span>
                )}
              </p>
              <p className="text-muted-foreground text-sm">
                {[
                  t(`roles.${a.role}.name`),
                  a.person &&
                    t("accounts.isPerson", { name: personName(a.person) }),
                  a.email,
                  a.lastLoginAt
                    ? t("accounts.lastLogin", { when: ago(a.lastLoginAt) })
                    : t("accounts.neverLoggedIn"),
                ]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            </div>
            {can("accounts") && a.editable && (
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
                  {a.id !== me.id && can("owner") && (
                    <DropdownMenuItem onSelect={() => setHeir(a)}>
                      <Crown />
                      {t("accounts.handOver")}
                    </DropdownMenuItem>
                  )}
                  {a.id !== me.id && (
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
            )}
          </li>
        ))}
      </ul>
      {editing && (
        <AccountDialog
          account={editing === "new" ? null : editing}
          own={editing !== "new" && editing.id === me.id}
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
      <Confirm
        open={heir !== null}
        onOpenChange={() => setHeir(null)}
        title={t("accounts.handOverAsk", { name: heir?.username ?? "" })}
        confirm={t("accounts.handOver")}
        destructive
        onConfirm={async () => {
          if (!heir) return;
          await handOver.mutateAsync({ id: heir.id });
          // The own role is now a different one, and it comes from the server.
          window.location.reload();
        }}
      >
        {t("accounts.handOverText")}
      </Confirm>
    </Section>
  );
}

const NOBODY = "-";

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
  const me = useViewer();
  const utils = api.useUtils();
  const users = api.users.list.useQuery().data ?? [];
  const accounts = api.auth.accounts.useQuery().data ?? [];
  const done = {
    onSuccess: () =>
      Promise.all([
        utils.auth.accounts.invalidate(),
        utils.users.own.invalidate(),
      ]),
  };
  const create = api.auth.createAccount.useMutation(done);
  const update = api.auth.updateAccount.useMutation(done);
  const [username, setUsername] = useState(account?.username ?? "");
  const [email, setEmail] = useState(account?.email ?? "");
  const [role, setRole] = useState<Role>(account?.role ?? "member");
  const [person, setPerson] = useState(account?.person?.id ?? NOBODY);
  const [password, setPassword] = useState("");
  const data = {
    email: email.trim() || null,
    role,
    password: password || null,
  };
  const taken = new Set(
    accounts.flatMap((a) =>
      a.id !== account?.id && a.person ? [a.person.id] : [],
    ),
  );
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
          ? update.mutateAsync({
              id: account.id,
              ...data,
              role: own ? null : role,
              personId: person === NOBODY ? null : person,
            })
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
      {!own && (
        <FormRow
          label={t("accounts.role")}
          htmlFor="account-role"
          help={t(`roles.${role}.text`)}
        >
          <RoleSelect
            id="account-role"
            roles={assignable(me.role)}
            value={role}
            onChange={setRole}
          />
        </FormRow>
      )}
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
      {account && (
        <FormRow
          label={t("accounts.person")}
          htmlFor="account-person"
          help={t("accounts.personHelp")}
        >
          <Select value={person} onValueChange={setPerson}>
            <SelectTrigger id="account-person" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NOBODY}>{t("common.nobody")}</SelectItem>
              {users
                .filter((u) => !taken.has(u.id))
                .map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {personName(u)}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </FormRow>
      )}
    </FormDialog>
  );
}

/** For all pictures in the interface, therefore only for admins. */
function Pictures() {
  const { t } = useI18n();
  const utils = api.useUtils();
  const on = api.auth.gravatar.useQuery().data;
  const save = api.auth.setGravatar.useMutation({
    onSuccess: () => utils.invalidate(),
  });
  return (
    <Section
      title={<label htmlFor="gravatar">{t("accounts.gravatar")}</label>}
      description={t("accounts.gravatarText")}
      action={
        <Switch
          id="gravatar"
          checked={save.isPending ? save.variables : (on ?? false)}
          disabled={on === undefined || save.isPending}
          onCheckedChange={(next) => save.mutate(next)}
        />
      }
    />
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
