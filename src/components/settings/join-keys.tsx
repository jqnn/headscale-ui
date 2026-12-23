"use client";

import { Plus } from "lucide-react";
import { useState } from "react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Switch } from "~/components/ui/switch";
import { inDays } from "~/lib/format";
import type { HsUser } from "~/lib/headscale-types";
import { filterKeys, KEY_KINDS } from "~/lib/keys";
import { personName, tagName } from "~/lib/nodes";
import { api } from "~/trpc/react";
import { FormDialog, FormRow } from "../app/form-dialog";
import { Section } from "../app/page";
import { useCan } from "../app/viewer";
import { TagPicker } from "../policy/tag-picker";
import { useTags } from "../policy/use-policy";
import {
  Duration,
  Rows,
  SecretDialog,
  validDays,
  type Secret,
} from "./key-parts";

const STATE = {
  used: "keys.used",
  expired: "keys.expired",
  revoked: "keys.revoked",
} as const;

const ANY = "all";

/** All join keys, or with `self` only those for the own person. */
export function JoinKeys({ self }: { self?: HsUser }) {
  const { t, listing, date } = useI18n();
  const can = useCan();
  const mayChange = !!self || can("keys");
  const utils = api.useUtils();
  const query = api.keys.join.useQuery();
  const revoke = api.keys.revokeJoin.useMutation({
    onSuccess: () => utils.keys.join.invalidate(),
  });
  const [adding, setAdding] = useState(false);
  const [secret, setSecret] = useState<Secret | null>(null);
  const [all, setAll] = useState(false);
  const [owner, setOwner] = useState(self?.id ?? ANY);
  const [kind, setKind] = useState<string>(ANY);
  const everything = query.data ?? [];
  const keys = filterKeys(everything, {
    owner: owner === ANY ? null : owner,
    kind: kind === ANY ? null : kind,
  });
  const valid = keys.filter((k) => k.state === "valid");
  const owners = new Map(
    everything.flatMap((k) =>
      k.user && !k.tags.length ? [[k.user.id, personName(k.user)]] : [],
    ),
  );
  const filtered = !self && (owner !== ANY || kind !== ANY);
  const old = keys.length - valid.length;

  return (
    <Section
      title={t("keys.join")}
      description={t("keys.joinText")}
      action={
        mayChange && (
          <Button variant="outline" onClick={() => setAdding(true)}>
            <Plus />
            {t("keys.create")}
          </Button>
        )
      }
    >
      {!self && everything.length > 1 && (
        <div className="mb-3 flex flex-wrap gap-2">
          <Select value={owner} onValueChange={setOwner}>
            <SelectTrigger
              aria-label={t("devices.filterPerson")}
              className="w-52 max-sm:flex-1"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>{t("keys.allPeople")}</SelectItem>
              {[...owners].map(([id, name]) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
              {everything.some((k) => k.tags.length > 0) && (
                <SelectItem value="tags">{t("keys.withTag")}</SelectItem>
              )}
            </SelectContent>
          </Select>
          <Select value={kind} onValueChange={setKind}>
            <SelectTrigger
              aria-label={t("keys.kind")}
              className="w-44 max-sm:flex-1"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ANY}>{t("keys.allKinds")}</SelectItem>
              {KEY_KINDS.map((k) => (
                <SelectItem key={k} value={k}>
                  {t(`keys.kinds.${k}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      <Rows
        query={query}
        failed={t("failure.joinKeys")}
        empty={
          filtered ? (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {t("keys.noMatch")}
              <Button
                variant="outline"
                onClick={() => {
                  setOwner(ANY);
                  setKind(ANY);
                }}
              >
                {t("devices.showAll")}
              </Button>
            </div>
          ) : (
            t("keys.none")
          )
        }
        rows={() =>
          (all ? keys : valid).map((k) => {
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
              revoke:
                open && mayChange
                  ? {
                      title: t("keys.joinRevokeAsk"),
                      text: t("keys.joinRevokeText"),
                      run: () => revoke.mutateAsync({ id: k.id }),
                    }
                  : undefined,
            };
          })
        }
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
          self={self}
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

const NOBODY = "-";

function CreateJoinKey({
  self,
  onClose,
  onCreated,
}: {
  self?: HsUser;
  onClose: () => void;
  onCreated: (key: string) => void;
}) {
  const { t } = useI18n();
  const people = api.users.list.useQuery(undefined, { enabled: !self });
  const users = people.data;
  const { ensure } = useTags();
  const generation = api.status.get.useQuery().data?.generation;
  const create = api.keys.createJoin.useMutation();
  const [owner, setOwner] = useState<string>();
  const [tags, setTags] = useState<string[]>([]);
  const [reusable, setReusable] = useState(false);
  const [ephemeral, setEphemeral] = useState(false);
  const [days, setDays] = useState("30");
  const [description, setDescription] = useState("");
  const person = self?.id ?? owner ?? users?.[0]?.id ?? NOBODY;
  const nobody = person === NOBODY;
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={t("keys.createJoin")}
      submit={t("keys.createVerb")}
      disabled={(nobody && !tags.length) || !validDays(days)}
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
      {!self && (
        <FormRow
          label={t("keys.joinOwner")}
          htmlFor="key-owner"
          error={!users && people.error && t("failure.people")}
        >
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
      )}
      {nobody && (
        <FormRow label={t("common.tag")}>
          <TagPicker value={tags} onChange={setTags} />
        </FormRow>
      )}
      <Duration value={days} onChange={setDays} />
      {generation === "0.30" && (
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
