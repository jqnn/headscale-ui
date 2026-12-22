"use client";

import { Plus } from "lucide-react";
import { useState } from "react";

import { useI18n, type I18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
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
import { inDays } from "~/lib/format";
import { personName, tagName } from "~/lib/nodes";
import { api } from "~/trpc/react";
import { Confirm } from "../app/confirm";
import { CodeLine } from "../app/copy-button";
import { FormDialog, FormRow } from "../app/form-dialog";
import { Notice, Page, PageHeader, Section } from "../app/page";
import { useDraft } from "../config/draft";
import { TagPicker } from "../policy/tag-picker";
import { useTags } from "../policy/use-policy";
import { BACK } from "./section-page";

type Secret = {
  title: string;
  text: string;
  values: { label: string; value: string }[];
};
type Row = {
  id: string;
  title: string;
  text: string;
  revoke?: { title: string; text: string; run: () => Promise<unknown> };
};

export function KeysPage() {
  const { t } = useI18n();
  const { isAdmin, generation } = useDraft();
  return (
    <Page>
      <PageHeader
        back={BACK}
        title={t("nav.keys")}
        description={t("keys.text")}
      />
      {isAdmin ? (
        <>
          <JoinKeys />
          <ApiKeys />
          {generation !== "0.29" && <OAuthClients />}
        </>
      ) : (
        <Notice>{t("keys.adminOnly")}</Notice>
      )}
    </Page>
  );
}

const STATE = {
  used: "keys.used",
  expired: "keys.expired",
  revoked: "keys.revoked",
} as const;

function JoinKeys() {
  const { t, listing, date } = useI18n();
  const utils = api.useUtils();
  const query = api.keys.join.useQuery();
  const revoke = api.keys.revokeJoin.useMutation({
    onSuccess: () => utils.keys.join.invalidate(),
  });
  const [adding, setAdding] = useState(false);
  const [secret, setSecret] = useState<Secret | null>(null);
  const [all, setAll] = useState(false);
  const keys = query.data ?? [];
  const valid = keys.filter((k) => k.state === "valid");
  const old = keys.length - valid.length;

  return (
    <Section
      title={t("keys.join")}
      description={t("keys.joinText")}
      action={
        <Button variant="outline" onClick={() => setAdding(true)}>
          <Plus />
          {t("keys.create")}
        </Button>
      }
    >
      <Rows
        loading={query.isPending}
        error={query.error?.message}
        empty={t("keys.none")}
        rows={(all ? keys : valid).map((k) => {
          const kind = [
            k.reusable ? t("keys.reusable") : t("keys.once"),
            k.ephemeral && t("keys.forEphemeral"),
          ]
            .filter(Boolean)
            .join(", ");
          const open = k.state === "valid";
          return {
            id: k.id,
            title:
              k.description ||
              (k.tags.length
                ? t("keys.forTags", { tags: listing(k.tags.map(tagName)) })
                : t("keys.forPerson", {
                    name: k.user ? personName(k.user) : t("keys.noOne"),
                  })),
            text: open
              ? `${kind}. ${k.expiry ? t("keys.validUntil", { date: date(k.expiry) }) : t("keys.neverExpires")}. ${t("keys.startsWith", { prefix: k.prefix })}`
              : [
                  t(STATE[k.state as keyof typeof STATE]),
                  k.created && t("keys.createdOn", { date: date(k.created) }),
                ]
                  .filter(Boolean)
                  .join(", "),
            revoke: open
              ? {
                  title: t("keys.joinRevokeAsk"),
                  text: t("keys.joinRevokeText"),
                  run: () => revoke.mutateAsync({ id: k.id }),
                }
              : undefined,
          };
        })}
      />
      {old > 0 && (
        <Button
          variant="ghost"
          className="mt-2 -ml-3.5"
          onClick={() => setAll(!all)}
        >
          {all ? t("keys.onlyValid") : t("keys.showInvalid", { n: old })}
        </Button>
      )}
      {adding && (
        <CreateJoinKey
          onClose={() => setAdding(false)}
          onCreated={(value) => {
            void utils.keys.join.invalidate();
            setSecret({
              title: t("keys.joinOne"),
              text: t("keys.copyNow"),
              values: [{ label: t("keys.one"), value }],
            });
          }}
        />
      )}
      <SecretDialog secret={secret} onClose={() => setSecret(null)} />
    </Section>
  );
}

/** Tage, die ein Schlüssel gilt. */
const DURATIONS = [
  { days: 1, label: "keys.oneDay" },
  { days: 7, label: "keys.oneWeek" },
  { days: 30 },
  { days: 90 },
  { days: 365, label: "keys.oneYear" },
] as const;

function Duration({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  const { t } = useI18n();
  return (
    <FormRow label={t("keys.validFor")} htmlFor="key-duration">
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id="key-duration" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {DURATIONS.map((d) => (
            <SelectItem key={d.days} value={String(d.days)}>
              {"label" in d ? t(d.label) : t("keys.days", { n: d.days })}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FormRow>
  );
}

const NOBODY = "-";

function CreateJoinKey({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: (key: string) => void;
}) {
  const { t } = useI18n();
  const users = api.users.list.useQuery().data;
  const { ensure } = useTags();
  const { generation } = useDraft();
  const create = api.keys.createJoin.useMutation();
  const [owner, setOwner] = useState<string>();
  const [tags, setTags] = useState<string[]>([]);
  const [reusable, setReusable] = useState(false);
  const [ephemeral, setEphemeral] = useState(false);
  const [days, setDays] = useState("30");
  const [description, setDescription] = useState("");
  const person = owner ?? users?.[0]?.id ?? NOBODY;
  const nobody = person === NOBODY;
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={t("keys.createJoin")}
      submit={t("keys.createVerb")}
      disabled={nobody && !tags.length}
      onSubmit={async () => {
        if (nobody) await ensure(tags);
        const { key } = await create.mutateAsync({
          userId: nobody ? undefined : person,
          tags: nobody ? tags : [],
          reusable,
          ephemeral,
          expiry: inDays(Number(days)),
          description: description || undefined,
        });
        onCreated(key);
      }}
    >
      <FormRow label={t("keys.joinOwner")} htmlFor="key-owner">
        <Select value={person} onValueChange={setOwner}>
          <SelectTrigger id="key-owner" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {users?.map((u) => (
              <SelectItem key={u.id} value={u.id}>
                {personName(u)}
              </SelectItem>
            ))}
            <SelectItem value={NOBODY}>{t("keys.joinNobody")}</SelectItem>
          </SelectContent>
        </Select>
      </FormRow>
      {nobody && (
        <FormRow label={t("common.tag")}>
          <TagPicker value={tags} onChange={setTags} />
        </FormRow>
      )}
      <Duration value={days} onChange={setDays} />
      {generation !== "0.29" && (
        <FormRow label={t("keys.note")} htmlFor="key-note">
          <Input
            id="key-note"
            placeholder={t("keys.notePlaceholder")}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </FormRow>
      )}
      <div className="flex items-start justify-between gap-6">
        <label htmlFor="key-reusable">
          {t("keys.manyDevices")}
          <span className="text-muted-foreground block text-sm">
            {t("keys.manyDevicesText")}
          </span>
        </label>
        <Switch
          id="key-reusable"
          checked={reusable}
          onCheckedChange={setReusable}
        />
      </div>
      <div className="flex items-start justify-between gap-6">
        <label htmlFor="key-ephemeral">
          {t("keys.ephemeral")}
          <span className="text-muted-foreground block text-sm">
            {t("keys.ephemeralText")}
          </span>
        </label>
        <Switch
          id="key-ephemeral"
          checked={ephemeral}
          onCheckedChange={setEphemeral}
        />
      </div>
    </FormDialog>
  );
}

function ApiKeys() {
  const { t, date, ago } = useI18n();
  const utils = api.useUtils();
  const query = api.keys.api.useQuery();
  const create = api.keys.createApi.useMutation();
  const revoke = api.keys.revokeApi.useMutation({
    onSuccess: () => utils.keys.api.invalidate(),
  });
  const [adding, setAdding] = useState(false);
  const [days, setDays] = useState("90");
  const [secret, setSecret] = useState<Secret | null>(null);
  const valid = (query.data ?? []).filter((k) => k.state === "valid");
  return (
    <Section
      title={t("keys.api")}
      description={t("keys.apiText")}
      action={
        <Button variant="outline" onClick={() => setAdding(true)}>
          <Plus />
          {t("keys.create")}
        </Button>
      }
    >
      <Rows
        loading={query.isPending}
        error={query.error?.message}
        empty={t("keys.none")}
        rows={valid.map((k) => ({
          id: k.id,
          title: k.ours
            ? t("keys.thisUi")
            : t("keys.startsWith", { prefix: k.prefix }),
          text: [
            k.expiry
              ? t("keys.validUntil", { date: date(k.expiry) })
              : t("keys.neverExpires"),
            k.lastSeen ? t("keys.lastUsed", { when: ago(k.lastSeen) }) : "",
          ]
            .filter(Boolean)
            .join(", "),
          revoke: k.ours
            ? undefined
            : {
                title: t("keys.apiRevokeAsk"),
                text: t("keys.apiRevokeText"),
                run: () => revoke.mutateAsync({ id: k.id, prefix: k.prefix }),
              },
        }))}
      />
      {adding && (
        <FormDialog
          open
          onOpenChange={setAdding}
          title={t("keys.createApi")}
          description={t("keys.createApiText")}
          submit={t("keys.createVerb")}
          onSubmit={async () => {
            const { key } = await create.mutateAsync({
              expiry: inDays(Number(days)),
            });
            void utils.keys.api.invalidate();
            setSecret({
              title: t("keys.apiOne"),
              text: t("keys.copyNow"),
              values: [{ label: t("keys.one"), value: key }],
            });
          }}
        >
          <Duration value={days} onChange={setDays} />
        </FormDialog>
      )}
      <SecretDialog secret={secret} onClose={() => setSecret(null)} />
    </Section>
  );
}

const SCOPES = [
  { value: "devices:core", label: "keys.scopes.devices" },
  { value: "devices:routes", label: "keys.scopes.routes" },
  { value: "devices:posture_attributes", label: "keys.scopes.attributes" },
  { value: "auth_keys", label: "keys.scopes.authKeys" },
  { value: "users", label: "keys.scopes.users" },
  { value: "policy_file", label: "keys.scopes.policy" },
  { value: "feature_settings", label: "keys.scopes.settings" },
  { value: "oauth_keys", label: "keys.scopes.oauth" },
] as const;
const scopeText = (scope: string, { t }: I18n) => {
  if (scope === "all") return t("keys.scopes.all");
  if (scope === "all:read") return t("keys.scopes.allRead");
  const read = scope.endsWith(":read");
  const known = SCOPES.find((s) => s.value === scope.replace(/:read$/, ""));
  if (!known) return scope;
  const label = t(known.label);
  return read ? t("keys.scopes.read", { scope: label }) : label;
};

function OAuthClients() {
  const i18n = useI18n();
  const { t, listing } = i18n;
  const utils = api.useUtils();
  const query = api.keys.oauth.useQuery();
  const create = api.keys.createOAuth.useMutation();
  const remove = api.keys.deleteOAuth.useMutation({
    onSuccess: () => utils.keys.oauth.invalidate(),
  });
  const { ensure } = useTags();
  const [adding, setAdding] = useState(false);
  const [description, setDescription] = useState("");
  const [scopes, setScopes] = useState<Record<string, "read" | "write">>({});
  const [tags, setTags] = useState<string[]>([]);
  const [secret, setSecret] = useState<Secret | null>(null);
  const list = Object.entries(scopes).map(([s, level]) =>
    level === "read" ? `${s}:read` : s,
  );
  // Geräte, die ein Programm anlegt, gehören keiner Person.
  const needsTags =
    scopes["devices:core"] === "write" || scopes.auth_keys === "write";
  return (
    <Section
      title={t("keys.oauth")}
      description={t("keys.oauthText")}
      action={
        <Button
          variant="outline"
          onClick={() => {
            setDescription("");
            setScopes({});
            setTags([]);
            setAdding(true);
          }}
        >
          <Plus />
          {t("keys.createClient")}
        </Button>
      }
    >
      <Rows
        loading={query.isPending}
        error={query.error?.message}
        empty={t("keys.noClient")}
        rows={(query.data ?? [])
          .filter((c) => c.state === "valid")
          .map((c) => ({
            id: c.id,
            title: c.description || c.id,
            text: t("keys.may", {
              scopes: listing(c.scopes.map((s) => scopeText(s, i18n))),
            }),
            revoke: {
              title: t("keys.oauthRemoveAsk"),
              text: t("keys.oauthRemoveText"),
              run: () => remove.mutateAsync({ id: c.id }),
            },
          }))}
      />
      {adding && (
        <FormDialog
          open
          onOpenChange={setAdding}
          title={t("keys.createOauth")}
          submit={t("keys.createVerb")}
          className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
          disabled={!list.length || (needsTags && !tags.length)}
          onSubmit={async () => {
            await ensure(tags);
            const created = await create.mutateAsync({
              description,
              scopes: list,
              tags,
            });
            void utils.keys.oauth.invalidate();
            setSecret({
              title: t("keys.oauthOne"),
              text: t("keys.copySecret"),
              values: [
                { label: t("accounts.clientId"), value: created.id },
                { label: t("accounts.clientSecret"), value: created.key },
              ],
            });
          }}
        >
          <FormRow label={t("keys.notePlaceholder")} htmlFor="oauth-name">
            <Input
              id="oauth-name"
              autoFocus
              placeholder="Terraform"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </FormRow>
          <fieldset>
            <legend className="font-medium">{t("keys.scopesAsk")}</legend>
            <ul className="mt-1 divide-y">
              {SCOPES.map((s) => (
                <li key={s.value} className="flex min-h-11 items-center gap-3">
                  <label className="flex flex-1 items-center gap-3">
                    <Checkbox
                      checked={s.value in scopes}
                      onCheckedChange={(on) => {
                        const { [s.value]: _, ...rest } = scopes;
                        setScopes(
                          on === true ? { ...rest, [s.value]: "read" } : rest,
                        );
                      }}
                    />
                    {t(s.label)}
                  </label>
                  {s.value in scopes && (
                    <Select
                      value={scopes[s.value]}
                      onValueChange={(level) =>
                        setScopes({
                          ...scopes,
                          [s.value]: level as "read" | "write",
                        })
                      }
                    >
                      <SelectTrigger
                        aria-label={t("keys.scopeLevel", { scope: t(s.label) })}
                        className="h-8 w-32"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="read">{t("common.view")}</SelectItem>
                        <SelectItem value="write">
                          {t("common.change")}
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </li>
              ))}
            </ul>
          </fieldset>
          {needsTags && (
            <FormRow
              label={t("keys.newDeviceTags")}
              help={t("keys.newDeviceTagsHelp")}
            >
              <TagPicker value={tags} onChange={setTags} />
            </FormRow>
          )}
        </FormDialog>
      )}
      <SecretDialog secret={secret} onClose={() => setSecret(null)} />
    </Section>
  );
}

function Rows({
  rows,
  loading,
  error,
  empty,
}: {
  rows: Row[];
  loading: boolean;
  error?: string;
  empty: string;
}) {
  const { t } = useI18n();
  const [asking, setAsking] = useState<Row | null>(null);
  if (error) return <Notice tone="error">{error}</Notice>;
  if (loading) return <Skeleton className="h-14" />;
  if (!rows.length) return <p className="text-muted-foreground">{empty}</p>;
  return (
    <>
      <ul className="divide-y border-y">
        {rows.map((row) => (
          <li key={row.id} className="flex min-h-16 items-center gap-4 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="font-medium break-words">{row.title}</p>
              <p className="text-muted-foreground text-sm break-words">
                {row.text}
              </p>
            </div>
            {row.revoke && (
              <Button variant="outline" onClick={() => setAsking(row)}>
                {t("keys.revoke")}
              </Button>
            )}
          </li>
        ))}
      </ul>
      <Confirm
        open={asking !== null}
        onOpenChange={() => setAsking(null)}
        title={asking?.revoke?.title ?? ""}
        confirm={t("keys.revoke")}
        destructive
        onConfirm={async () => asking?.revoke?.run()}
      >
        {asking?.revoke?.text}
      </Confirm>
    </>
  );
}

function SecretDialog({
  secret,
  onClose,
}: {
  secret: Secret | null;
  onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <Dialog open={secret !== null} onOpenChange={(open) => !open && onClose()}>
      {/* Ein Klick daneben soll den Schlüssel nicht verschwinden lassen. */}
      <DialogContent onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{secret?.title}</DialogTitle>
          <DialogDescription>{secret?.text}</DialogDescription>
        </DialogHeader>
        {secret?.values.map((v) => (
          <div key={v.label} className="space-y-1.5">
            {secret.values.length > 1 && (
              <p className="font-medium">{v.label}</p>
            )}
            <CodeLine
              text={v.value}
              label={t("common.copyItem", { name: v.label })}
            />
          </div>
        ))}
        <DialogFooter>
          <Button onClick={onClose}>{t("common.done")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
