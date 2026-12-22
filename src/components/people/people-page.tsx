"use client";

import { MoreHorizontal, Pencil, Plus, Trash2, Users } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Skeleton } from "~/components/ui/skeleton";

import type { HsNode, HsUser } from "~/lib/headscale-types";
import { personName } from "~/lib/nodes";
import { renameSelector } from "~/lib/policy/model";
import { groupName, groupsOf, setGroups } from "~/lib/policy/groups";
import { api } from "~/trpc/react";
import { Avatar } from "../app/avatar";
import { Confirm } from "../app/confirm";
import { FormDialog, FormRow } from "../app/form-dialog";
import { Empty, Notice, Page, PageHeader } from "../app/page";
import { useCan } from "../app/viewer";
import { useDraft } from "../config/draft";
import { usePolicy } from "../policy/use-policy";

export function PeoplePage() {
  const { t, listing, ago } = useI18n();
  const draft = useDraft();
  const can = useCan();
  const users = api.users.list.useQuery();
  const nodes = api.nodes.list.useQuery(undefined, {
    refetchInterval: 15_000,
  }).data;
  const { policy, editable: mayEditGroups } = usePolicy();
  const [adding, setAdding] = useState(false);
  const [grouping, setGrouping] = useState<HsUser | null>(null);
  const [renaming, setRenaming] = useState<HsUser | null>(null);
  const [removing, setRemoving] = useState<HsUser | null>(null);
  const oidc = !!draft.get<string>("oidc.issuer");

  const nodesOf = useMemo(() => {
    const owned = new Map<string, HsNode[]>();
    for (const node of nodes ?? []) {
      if (!node.owner || node.tags.length) continue;
      const own = owned.get(node.owner.id);
      if (own) own.push(node);
      else owned.set(node.owner.id, [node]);
    }
    return owned;
  }, [nodes]);

  return (
    <Page>
      <PageHeader
        title={t("nav.people")}
        description={oidc ? t("people.textSso") : t("people.text")}
        actions={
          can("people") && (
            <Button onClick={() => setAdding(true)}>
              <Plus />
              {t("people.add")}
            </Button>
          )
        }
      />
      {users.error && <Notice tone="error">{users.error.message}</Notice>}
      {users.isPending && (
        <div className="space-y-3" aria-label={t("people.loading")}>
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      )}
      {users.data?.length === 0 && (
        <Empty title={t("people.empty")}>{t("people.emptyText")}</Empty>
      )}
      {!!users.data?.length && (
        <ul className="divide-y border-y">
          {users.data.map((user) => {
            const own = nodesOf.get(user.id) ?? [];
            const online = own.filter((n) => n.online).length;
            const seen = own
              .flatMap((n) => n.lastSeen ?? [])
              .sort()
              .at(-1);
            const groups = groupsOf(policy, user).map(groupName);
            return (
              <li key={user.id} className="flex items-center gap-4 py-3.5">
                <Avatar
                  name={personName(user)}
                  src={user.avatar}
                  className="size-10 text-base"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {personName(user)}
                    {user.displayName &&
                      !`${user.displayName} (`.startsWith(`${user.name} (`) && (
                        <span className="text-muted-foreground ml-2 font-normal">
                          {user.name}
                        </span>
                      )}
                  </p>
                  <p className="text-muted-foreground text-sm">
                    {[
                      user.email,
                      user.provider === "oidc" && t("people.viaProvider"),
                      groups.length > 0 &&
                        t("people.inGroups", { groups: listing(groups) }),
                    ]
                      .filter(Boolean)
                      .join(", ") || t("people.manual")}
                  </p>
                </div>
                {own.length > 0 ? (
                  <Link
                    href={`/devices?person=${user.id}`}
                    className="hover:text-primary rounded-md text-right underline-offset-4 hover:underline"
                  >
                    {t("common.devices", { n: own.length })}
                    <span className="text-muted-foreground block text-sm">
                      {online === own.length
                        ? t("people.allOnline")
                        : online || !seen
                          ? t("people.someOnline", { online })
                          : t("people.lastSeen", { when: ago(seen) })}
                    </span>
                  </Link>
                ) : (
                  <span className="text-muted-foreground">
                    {t("common.noDevice")}
                  </span>
                )}
                {(can("people") || mayEditGroups) && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t("common.editItem", {
                          name: personName(user),
                        })}
                      >
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {mayEditGroups && (
                        <DropdownMenuItem onSelect={() => setGrouping(user)}>
                          <Users />
                          {t("people.changeGroups")}
                        </DropdownMenuItem>
                      )}
                      {can("people") && user.provider === "local" && (
                        <DropdownMenuItem onSelect={() => setRenaming(user)}>
                          <Pencil />
                          {t("common.rename")}
                        </DropdownMenuItem>
                      )}
                      {can("people") && (
                        <DropdownMenuItem
                          variant="destructive"
                          onSelect={() => setRemoving(user)}
                        >
                          <Trash2 />
                          {t("common.remove")}
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!oidc && can("features") && draft.state?.file && (
        <p className="text-muted-foreground mt-6">
          {t.rich("people.ssoHint", {
            link: (c) => (
              <Link
                href="/settings/oidc"
                className="text-foreground rounded underline underline-offset-3"
              >
                {c}
              </Link>
            ),
          })}
        </p>
      )}

      {adding && <AddPerson onClose={() => setAdding(false)} />}
      {grouping && (
        <GroupsDialog user={grouping} onClose={() => setGrouping(null)} />
      )}
      {renaming && (
        <RenamePerson user={renaming} onClose={() => setRenaming(null)} />
      )}
      <RemovePerson
        user={removing}
        nodes={(removing && nodesOf.get(removing.id)) ?? []}
        onClose={() => setRemoving(null)}
      />
    </Page>
  );
}

function AddPerson({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const utils = api.useUtils();
  const create = api.users.create.useMutation({
    onSuccess: () => utils.users.list.invalidate(),
  });
  const [form, setForm] = useState({ name: "", displayName: "", email: "" });
  const field = (key: keyof typeof form) => ({
    id: `person-${key}`,
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm({ ...form, [key]: e.target.value }),
  });
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={t("people.add")}
      submit={t("common.add")}
      disabled={!form.name.trim()}
      onSubmit={() =>
        create.mutateAsync({
          name: form.name,
          displayName: form.displayName || undefined,
          email: form.email || undefined,
        })
      }
    >
      <FormRow
        label={t("common.username")}
        htmlFor="person-name"
        help={t("people.usernameHelp")}
      >
        <Input
          {...field("name")}
          autoFocus
          autoCapitalize="none"
          spellCheck={false}
        />
      </FormRow>
      <FormRow label={t("people.displayName")} htmlFor="person-displayName">
        <Input {...field("displayName")} />
      </FormRow>
      <FormRow label={t("people.email")} htmlFor="person-email">
        <Input {...field("email")} type="email" />
      </FormRow>
    </FormDialog>
  );
}

/** Groups are part of the access rules; here seen from the person's side. */
function GroupsDialog({
  user,
  onClose,
}: {
  user: HsUser;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { policy, text, commit } = usePolicy();
  const [chosen, setChosen] = useState(() => groupsOf(policy, user));
  const [added, setAdded] = useState("");
  const [created, setCreated] = useState<string[]>([]);
  const name = added.trim().toLowerCase();
  const valid = /^[a-z][a-z0-9-]*$/.test(name);
  const all = [...new Set([...Object.keys(policy.groups ?? {}), ...created])];
  const add = () => {
    if (!valid) return;
    const key = `group:${name}`;
    if (!all.includes(key)) setCreated([...created, key]);
    setChosen([...new Set([...chosen, key])]);
    setAdded("");
  };
  const next = setGroups(text, user, chosen);
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={t("people.groupsOf", { name: personName(user) })}
      description={t("groups.text")}
      submit={t("common.save")}
      disabled={next === text}
      onSubmit={() => commit(next, t("groups.saved"))}
    >
      {all.length > 0 && (
        <ul className="max-h-64 overflow-y-auto">
          {all.map((key) => (
            <li key={key}>
              <label className="hover:bg-muted -mx-2 flex min-h-10 items-center gap-3 rounded-lg px-2">
                <Checkbox
                  checked={chosen.includes(key)}
                  onCheckedChange={(on) =>
                    setChosen(
                      on === true
                        ? [...chosen, key]
                        : chosen.filter((k) => k !== key),
                    )
                  }
                />
                {groupName(key)}
              </label>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <Input
          aria-label={t("groups.add")}
          placeholder={t("people.newGroup")}
          autoCapitalize="none"
          value={added}
          aria-invalid={added !== "" && !valid}
          onChange={(e) => setAdded(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            add();
          }}
        />
        <Button type="button" variant="outline" disabled={!valid} onClick={add}>
          <Plus />
          {t("common.create")}
        </Button>
      </div>
      {added !== "" && !valid && (
        <p className="text-destructive text-sm">{t("groups.nameRules")}</p>
      )}
    </FormDialog>
  );
}

function RenamePerson({
  user,
  onClose,
}: {
  user: HsUser;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const utils = api.useUtils();
  const { text, editable, save } = usePolicy();
  const rename = api.users.rename.useMutation();
  const [name, setName] = useState(user.name);
  const renamed = renameSelector(text, `${user.name}@`, `${name.trim()}@`);
  const used = text.includes(`"${user.name}@`);
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={t("common.renameItem", { name: user.name })}
      submit={t("common.rename")}
      disabled={!name.trim() || name.trim() === user.name}
      description={
        used
          ? editable
            ? t("people.rulesFollow")
            : t("people.rulesStay")
          : undefined
      }
      onSubmit={async () => {
        await rename.mutateAsync({
          user: { id: user.id, name: user.name },
          name,
        });
        if (used && editable) await save(renamed);
        await utils.invalidate();
      }}
    >
      <FormRow label={t("common.username")} htmlFor="rename-person">
        <Input
          id="rename-person"
          autoFocus
          autoCapitalize="none"
          spellCheck={false}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </FormRow>
    </FormDialog>
  );
}

function RemovePerson({
  user,
  nodes,
  onClose,
}: {
  user: HsUser | null;
  nodes: HsNode[];
  onClose: () => void;
}) {
  const { t, listing } = useI18n();
  const utils = api.useUtils();
  const remove = api.users.delete.useMutation();
  const removeNode = api.nodes.delete.useMutation();
  const name = user ? personName(user) : "";
  return (
    <Confirm
      open={user !== null}
      onOpenChange={onClose}
      title={t("common.removeAsk", { name })}
      confirm={
        nodes.length
          ? t("people.removeWith", { n: nodes.length })
          : t("common.remove")
      }
      destructive
      onConfirm={async () => {
        if (!user) return;
        try {
          // Headscale only deletes people without devices.
          for (const { id, name } of nodes)
            await removeNode.mutateAsync({ node: { id, name } });
          await remove.mutateAsync({ user: { id: user.id, name: user.name } });
          toast.success(t("people.removed", { name }));
        } finally {
          await utils.invalidate();
        }
      }}
    >
      {nodes.length
        ? t("people.removeText", {
            names: listing(nodes.map((n) => n.name)),
            n: nodes.length,
          })
        : t("people.removeTextEmpty")}
    </Confirm>
  );
}
