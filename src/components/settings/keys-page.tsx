"use client";

import { Plus } from "lucide-react";
import { useState } from "react";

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
import { ago, date, inDays, listing } from "~/lib/format";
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
  const { isAdmin, generation } = useDraft();
  return (
    <Page>
      <PageHeader
        back={BACK}
        title="Schlüssel"
        description="Jeder Schlüssel ist nur beim Erstellen einmal vollständig zu sehen."
      />
      {isAdmin ? (
        <>
          <JoinKeys />
          <ApiKeys />
          {generation !== "0.29" && <OAuthClients />}
        </>
      ) : (
        <Notice>Schlüssel sehen nur Konten mit Admin-Rechten.</Notice>
      )}
    </Page>
  );
}

const STATE = {
  used: "Benutzt",
  expired: "Abgelaufen",
  revoked: "Gesperrt",
};

function JoinKeys() {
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
      title="Beitrittsschlüssel"
      description="Damit tritt ein Gerät ohne Rückfrage bei, zum Beispiel per Skript oder im Container."
      action={
        <Button variant="outline" onClick={() => setAdding(true)}>
          <Plus />
          Schlüssel erstellen
        </Button>
      }
    >
      <Rows
        loading={query.isPending}
        error={query.error?.message}
        empty="Kein gültiger Schlüssel."
        rows={(all ? keys : valid).map((k) => {
          const kind = [
            k.reusable ? "Mehrfach" : "Einmal",
            k.ephemeral && "für kurzlebige Geräte",
          ]
            .filter(Boolean)
            .join(", ");
          const open = k.state === "valid";
          return {
            id: k.id,
            title:
              k.description ||
              (k.tags.length
                ? `Für Geräte mit Tag ${listing(k.tags.map(tagName))}`
                : `Für ${k.user ? personName(k.user) : "niemanden"}`),
            text: open
              ? `${kind}. ${k.expiry ? `Gilt bis ${date(k.expiry)}` : "Läuft nie ab"}. Beginnt mit ${k.prefix}`
              : `${STATE[k.state as keyof typeof STATE]}${k.created ? `, erstellt am ${date(k.created)}` : ""}`,
            revoke: open
              ? {
                  title: "Beitrittsschlüssel sperren?",
                  text: "Damit kann kein neues Gerät mehr beitreten. Geräte im Netz bleiben.",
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
          {all ? "Nur gültige zeigen" : `Auch ${old} ungültige zeigen`}
        </Button>
      )}
      {adding && (
        <CreateJoinKey
          onClose={() => setAdding(false)}
          onCreated={(value) => {
            void utils.keys.join.invalidate();
            setSecret({
              title: "Beitrittsschlüssel",
              text: "Kopiere ihn jetzt. Danach ist er nicht mehr zu sehen.",
              values: [{ label: "Schlüssel", value }],
            });
          }}
        />
      )}
      <SecretDialog secret={secret} onClose={() => setSecret(null)} />
    </Section>
  );
}

const DURATIONS = [
  { value: "1", label: "Ein Tag" },
  { value: "7", label: "Eine Woche" },
  { value: "30", label: "30 Tage" },
  { value: "90", label: "90 Tage" },
  { value: "365", label: "Ein Jahr" },
];

function Duration({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <FormRow label="Gültig für" htmlFor="key-duration">
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id="key-duration" className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {DURATIONS.map((d) => (
            <SelectItem key={d.value} value={d.value}>
              {d.label}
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
      title="Beitrittsschlüssel erstellen"
      submit="Erstellen"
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
      <FormRow label="Wem gehören die Geräte?" htmlFor="key-owner">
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
            <SelectItem value={NOBODY}>
              Niemandem, sie bekommen einen Tag
            </SelectItem>
          </SelectContent>
        </Select>
      </FormRow>
      {nobody && (
        <FormRow label="Tag">
          <TagPicker value={tags} onChange={setTags} />
        </FormRow>
      )}
      <Duration value={days} onChange={setDays} />
      {generation !== "0.29" && (
        <FormRow label="Notiz (optional)" htmlFor="key-note">
          <Input
            id="key-note"
            placeholder="Wofür ist er?"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </FormRow>
      )}
      <div className="flex items-start justify-between gap-6">
        <label htmlFor="key-reusable">
          Für mehrere Geräte
          <span className="text-muted-foreground block text-sm">
            Sonst gilt er nur einmal.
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
          Kurzlebige Geräte
          <span className="text-muted-foreground block text-sm">
            Sie verschwinden von selbst, wenn sie offline gehen.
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
      title="API-Schlüssel"
      description="Für Programme, die Headscale vollständig verwalten sollen. Gib sie nicht weiter."
      action={
        <Button variant="outline" onClick={() => setAdding(true)}>
          <Plus />
          Schlüssel erstellen
        </Button>
      }
    >
      <Rows
        loading={query.isPending}
        error={query.error?.message}
        empty="Kein gültiger Schlüssel."
        rows={valid.map((k) => ({
          id: k.id,
          title: k.ours ? "Diese Oberfläche" : `Beginnt mit ${k.prefix}`,
          text: [
            k.expiry ? `Gilt bis ${date(k.expiry)}` : "Läuft nie ab",
            k.lastSeen ? `zuletzt benutzt ${ago(k.lastSeen)}` : "",
          ]
            .filter(Boolean)
            .join(", "),
          revoke: k.ours
            ? undefined
            : {
                title: "API-Schlüssel sperren?",
                text: "Programme mit diesem Schlüssel verlieren sofort den Zugriff.",
                run: () => revoke.mutateAsync({ id: k.id, prefix: k.prefix }),
              },
        }))}
      />
      {adding && (
        <FormDialog
          open
          onOpenChange={setAdding}
          title="API-Schlüssel erstellen"
          description="Wer ihn hat, darf in Headscale alles."
          submit="Erstellen"
          onSubmit={async () => {
            const { key } = await create.mutateAsync({
              expiry: inDays(Number(days)),
            });
            void utils.keys.api.invalidate();
            setSecret({
              title: "API-Schlüssel",
              text: "Kopiere ihn jetzt. Danach ist er nicht mehr zu sehen.",
              values: [{ label: "Schlüssel", value: key }],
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
  { value: "devices:core", label: "Geräte" },
  { value: "devices:routes", label: "Freigegebene Netze" },
  { value: "devices:posture_attributes", label: "Geräteattribute" },
  { value: "auth_keys", label: "Beitrittsschlüssel" },
  { value: "users", label: "Personen" },
  { value: "policy_file", label: "Zugriffsregeln" },
  { value: "feature_settings", label: "Einstellungen" },
  { value: "oauth_keys", label: "OAuth-Clients" },
];
const scopeText = (scope: string) => {
  if (scope === "all") return "alles";
  if (scope === "all:read") return "alles ansehen";
  const read = scope.endsWith(":read");
  const label =
    SCOPES.find((s) => s.value === scope.replace(/:read$/, ""))?.label ?? scope;
  return read ? `${label} ansehen` : label;
};

function OAuthClients() {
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
      title="OAuth-Clients"
      description="Für Programme, die nur bestimmte Rechte bekommen sollen, etwa Terraform oder ein Kubernetes-Operator."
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
          Client erstellen
        </Button>
      }
    >
      <Rows
        loading={query.isPending}
        error={query.error?.message}
        empty="Kein Client."
        rows={(query.data ?? [])
          .filter((c) => c.state === "valid")
          .map((c) => ({
            id: c.id,
            title: c.description || c.id,
            text: `Darf: ${listing(c.scopes.map(scopeText))}`,
            revoke: {
              title: "OAuth-Client entfernen?",
              text: "Das Programm verliert sofort den Zugriff.",
              run: () => remove.mutateAsync({ id: c.id }),
            },
          }))}
      />
      {adding && (
        <FormDialog
          open
          onOpenChange={setAdding}
          title="OAuth-Client erstellen"
          submit="Erstellen"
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
              title: "OAuth-Client",
              text: "Kopiere das Secret jetzt. Danach ist es nicht mehr zu sehen.",
              values: [
                { label: "Client-ID", value: created.id },
                { label: "Client-Secret", value: created.key },
              ],
            });
          }}
        >
          <FormRow label="Wofür ist er?" htmlFor="oauth-name">
            <Input
              id="oauth-name"
              autoFocus
              placeholder="Terraform"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </FormRow>
          <fieldset>
            <legend className="font-medium">Was darf er?</legend>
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
                    {s.label}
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
                        aria-label={`${s.label}: Umfang`}
                        className="h-8 w-32"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="read">Ansehen</SelectItem>
                        <SelectItem value="write">Ändern</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                </li>
              ))}
            </ul>
          </fieldset>
          {needsTags && (
            <FormRow
              label="Tags für neue Geräte"
              help="Geräte, die dieser Client hinzufügt, bekommen einen dieser Tags."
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
                Sperren
              </Button>
            )}
          </li>
        ))}
      </ul>
      <Confirm
        open={asking !== null}
        onOpenChange={() => setAsking(null)}
        title={asking?.revoke?.title ?? ""}
        confirm="Sperren"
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
            <CodeLine text={v.value} label={`${v.label} kopieren`} />
          </div>
        ))}
        <DialogFooter>
          <Button onClick={onClose}>Fertig</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
