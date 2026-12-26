"use client";

import {
  Crown,
  MoreHorizontal,
  Pencil,
  Plus,
  SmartphoneNfc,
  Trash2,
} from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Switch } from "~/components/ui/switch";
import { personName } from "~/lib/nodes";
import { assignable, type Role } from "~/lib/roles";
import { EMAIL, isPassword, isWebAddress, problemWith } from "~/lib/validate";

import { api, type RouterOutputs } from "~/trpc/react";
import { Avatar } from "../app/avatar";
import { Confirm } from "../app/confirm";
import { RetryButton } from "../app/failure";
import { FormDialog, FormRow, TextField } from "../app/form-dialog";
import { Loaded } from "../app/loaded";
import { Page, PageHeader, Section } from "../app/page";
import { Line, RowsSkeleton } from "../app/skeletons";
import { useCan, useViewer } from "../app/viewer";
import { OwnPassword } from "./own-password";
import { RoleSelect } from "./role-select";
import { BACK } from "./section-page";
import { SecondFactor } from "./second-factor";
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
      <SecondFactor />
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
  const reset = api.auth.resetFactor.useMutation({
    onSuccess: () => utils.auth.accounts.invalidate(),
  });
  const handOver = api.auth.transferOwnership.useMutation();
  const [editing, setEditing] = useState<Account | "new" | null>(null);
  const [removing, setRemoving] = useState<Account | null>(null);
  const [heir, setHeir] = useState<Account | null>(null);
  const [locked, setLocked] = useState<Account | null>(null);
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
      <Loaded
        query={query}
        loading={t("accounts.loading")}
        failed={t("failure.accounts")}
        skeleton={
          <RowsSkeleton
            rows={2}
            avatar="size-7"
            action={null}
            className="py-3"
            bordered={false}
          />
        }
      >
        {(accounts) => (
          <ul className="divide-y">
            {accounts.map((a) => (
              <li key={a.id} className="flex items-center gap-4 py-3">
                <Avatar name={a.name ?? a.username} src={a.picture} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium" title={a.username}>
                    {a.username}
                    {a.id === me.id && (
                      <span className="text-muted-foreground">
                        {" "}
                        {t("accounts.you")}
                      </span>
                    )}
                  </p>
                  <p className="text-muted-foreground text-sm wrap-anywhere">
                    {[
                      t(`roles.${a.role}.name`),
                      a.person &&
                        t("accounts.isPerson", { name: personName(a.person) }),
                      a.email,
                      a.secondFactor && t("factor.has"),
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
                      {a.id !== me.id && a.secondFactor && (
                        <DropdownMenuItem onSelect={() => setLocked(a)}>
                          <SmartphoneNfc />
                          {t("factor.reset")}
                        </DropdownMenuItem>
                      )}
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
        )}
      </Loaded>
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
        open={locked !== null}
        onOpenChange={() => setLocked(null)}
        title={t("factor.resetAsk", { name: locked?.username ?? "" })}
        confirm={t("factor.reset")}
        onConfirm={async () => {
          if (locked) await reset.mutateAsync({ id: locked.id });
        }}
      >
        {t("factor.resetText")}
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
  const i18n = useI18n();
  const { t } = i18n;
  const me = useViewer();
  const utils = api.useUtils();
  const people = api.users.list.useQuery();
  const users = people.data ?? [];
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
  const problems = {
    email: problemWith(email.trim(), EMAIL, "errors.email", i18n),
    password: problemWith(password, isPassword, "errors.passwordShort", i18n),
  };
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
        !!problems.password ||
        !!problems.email ||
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
        <TextField
          id="account-name"
          label={t("common.username")}
          autoFocus
          autoCapitalize="none"
          autoComplete="off"
          value={username}
          onValue={setUsername}
        />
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
        <TextField
          id="account-password"
          label={account ? t("accounts.newPassword") : t("common.password")}
          help={
            account ? t("accounts.keepPassword") : t("accounts.passwordHelp")
          }
          problem={problems.password}
          type="password"
          autoComplete="new-password"
          value={password}
          onValue={setPassword}
        />
      )}
      <TextField
        id="account-email"
        label={t("accounts.email")}
        help={t("accounts.emailHelp")}
        problem={problems.email}
        type="email"
        value={email}
        onValue={setEmail}
      />
      {account && (
        <FormRow
          label={t("accounts.person")}
          htmlFor="account-person"
          help={t("accounts.personHelp")}
          error={!people.data && people.error && t("failure.people")}
        >
          <Select
            value={person}
            disabled={!people.data}
            onValueChange={setPerson}
          >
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
  const { data: on, error, refetch } = api.auth.gravatar.useQuery();
  const save = api.auth.setGravatar.useMutation({
    scope: { id: "gravatar" },
    meta: { undone: true },
    onSuccess: () => utils.invalidate(),
  });
  return (
    <Section
      title={<label htmlFor="gravatar">{t("accounts.gravatar")}</label>}
      description={t("accounts.gravatarText")}
      action={
        on === undefined && error ? (
          <RetryButton onRetry={refetch} variant="outline" />
        ) : (
          <Switch
            id="gravatar"
            checked={save.isPending ? save.variables : (on ?? false)}
            disabled={on === undefined}
            onCheckedChange={(next) => save.mutate(next)}
          />
        )
      }
    />
  );
}

function Connection() {
  const i18n = useI18n();
  const { t, date } = i18n;
  const utils = api.useUtils();
  const query = api.status.get.useQuery();
  const status = query.data;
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
  const problem = problemWith(url.trim(), isWebAddress, "errors.httpUrl", i18n);
  return (
    <Section
      title={t("accounts.connection")}
      description={
        status?.keyFromEnv
          ? t("accounts.keyFromEnv")
          : status?.online && status.keyExpiry
            ? t("accounts.keyUntil", { date: date(status.keyExpiry) })
            : undefined
      }
    >
      <Loaded
        query={query}
        loading={t("system.checking")}
        failed={t("failure.status")}
        skeleton={
          <p>
            <Line className="w-56" />
          </p>
        }
      >
        {(status) => (
          <>
            <p className="mb-4 wrap-anywhere">
              {status.url ?? t("common.notSet")}
            </p>
            <div className="flex flex-wrap gap-2">
              {!status.keyFromEnv && (
                <Button
                  variant="outline"
                  busy={renew.isPending}
                  disabled={!status.online}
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
          </>
        )}
      </Loaded>
      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title={t("accounts.changeConnection")}
        submit={t("setup.connect")}
        disabled={!url.trim() || !!problem || (!apiKey && !status?.canCheck)}
        onSubmit={() =>
          connect.mutateAsync({ url: url.trim(), apiKey: apiKey || undefined })
        }
      >
        <TextField
          id="connection-url"
          label={t("setup.url")}
          problem={problem}
          type="url"
          value={url}
          onValue={setUrl}
        />
        <TextField
          id="connection-key"
          label={t("accounts.apiKey")}
          help={status?.canCheck ? t("accounts.apiKeyHelp") : undefined}
          type="password"
          autoComplete="off"
          value={apiKey}
          onValue={setApiKey}
        />
      </FormDialog>
    </Section>
  );
}
