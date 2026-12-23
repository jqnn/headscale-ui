"use client";

import { Plus } from "lucide-react";
import { useState } from "react";

import { useI18n, type I18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { inDays } from "~/lib/format";
import { api } from "~/trpc/react";
import { FormDialog, FormRow } from "../app/form-dialog";
import { Page, PageHeader, Section } from "../app/page";
import { useCan } from "../app/viewer";
import { TagPicker } from "../policy/tag-picker";
import { useTags } from "../policy/use-policy";
import { JoinKeys } from "./join-keys";
import {
  Duration,
  Rows,
  SecretDialog,
  validDays,
  type Secret,
} from "./key-parts";
import { BACK } from "./section-page";

export function KeysPage() {
  const { t } = useI18n();
  const can = useCan();
  const generation = api.status.get.useQuery().data?.generation;
  return (
    <Page>
      <PageHeader
        back={BACK}
        title={t("nav.keys")}
        description={t("keys.text")}
      />
      {(can("keys") || can("audit")) && <JoinKeys />}
      {can("audit") && (
        <>
          <ApiKeys editable={can("admin")} />
          {generation === "0.30" && <OAuthClients editable={can("admin")} />}
        </>
      )}
    </Page>
  );
}

function ApiKeys({ editable }: { editable: boolean }) {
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
  return (
    <Section
      title={t("keys.api")}
      description={t("keys.apiText")}
      action={
        editable && (
          <Button variant="outline" onClick={() => setAdding(true)}>
            <Plus />
            {t("keys.create")}
          </Button>
        )
      }
    >
      <Rows
        query={query}
        failed={t("failure.apiKeys")}
        empty={t("keys.none")}
        rows={(keys) =>
          keys
            .filter((k) => k.state === "valid")
            .map((k) => ({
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
              revoke:
                k.ours || !editable
                  ? undefined
                  : {
                      title: t("keys.apiRevokeAsk"),
                      text: t("keys.apiRevokeText"),
                      run: () =>
                        revoke.mutateAsync({ id: k.id, prefix: k.prefix }),
                    },
            }))
        }
      />
      {adding && (
        <FormDialog
          open
          onOpenChange={setAdding}
          title={t("keys.createApi")}
          description={t("keys.createApiText")}
          submit={t("keys.createVerb")}
          disabled={!validDays(days)}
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

function OAuthClients({ editable }: { editable: boolean }) {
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
  // Devices created by a program do not belong to any person.
  const needsTags =
    scopes["devices:core"] === "write" || scopes.auth_keys === "write";
  return (
    <Section
      title={t("keys.oauth")}
      description={t("keys.oauthText")}
      action={
        editable && (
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
        )
      }
    >
      <Rows
        query={query}
        failed={t("failure.oauth")}
        empty={t("keys.noClient")}
        rows={(clients) =>
          clients
            .filter((c) => c.state === "valid")
            .map((c) => ({
              id: c.id,
              title: c.description || c.id,
              text: t("keys.may", {
                scopes: listing(c.scopes.map((s) => scopeText(s, i18n))),
              }),
              revoke: editable
                ? {
                    title: t("keys.oauthRemoveAsk"),
                    text: t("keys.oauthRemoveText"),
                    run: () => remove.mutateAsync({ id: c.id }),
                  }
                : undefined,
            }))
        }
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
