"use client";

import {
  Link as LinkIcon,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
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
import { useFieldError } from "~/hooks/use-field-error";
import { explainFailure, type Problem } from "~/lib/failure";
import type { HsNode, HsUser } from "~/lib/headscale-types";
import { inTurn } from "~/lib/in-turn";
import { personName } from "~/lib/nodes";
import { renameSelector } from "~/lib/policy/model";
import { groupName, groupsOf, setGroups } from "~/lib/policy/groups";
import { EMAIL, LABEL, problemWith, USER_NAME } from "~/lib/validate";
import { api } from "~/trpc/react";
import { Avatar } from "../app/avatar";
import { Confirm } from "../app/confirm";
import { FieldError } from "../app/failure";
import { FormDialog, TextField } from "../app/form-dialog";
import { LazyRows } from "../app/lazy";
import { Loaded } from "../app/loaded";
import { Empty, Page, PageHeader } from "../app/page";
import { Progress } from "../app/progress";
import { Line, RowsSkeleton } from "../app/skeletons";
import { useCan } from "../app/viewer";
import { useDraft } from "../config/draft";
import { usePolicy, useProviderGroups } from "../policy/use-policy";
import { InviteDialog, InviteLink, Invites, type NewInvite } from "./invites";

export function PeoplePage() {
  const { t, listing, ago } = useI18n();
  const draft = useDraft();
  const can = useCan();
  const users = api.users.list.useQuery();
  const devices = api.nodes.list.useQuery(undefined, {
    refetchInterval: 15_000,
  });
  const nodes = devices.data;
  const { policy, editable: mayEditGroups } = usePolicy();
  const [adding, setAdding] = useState(false);
  const [inviting, setInviting] = useState<{ user?: HsUser } | null>(null);
  const [invite, setInvite] = useState<NewInvite | null>(null);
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
            <>
              <Button
                variant="outline"
                disabled={!users.data}
                onClick={() => setInviting({})}
              >
                <LinkIcon />
                {t("invite.invite")}
              </Button>
              <Button onClick={() => setAdding(true)}>
                <Plus />
                {t("people.add")}
              </Button>
            </>
          )
        }
      />
      <Loaded
        query={users}
        loading={t("people.loading")}
        failed={t("failure.people")}
        skeleton={<RowsSkeleton avatar="size-10" className="py-3.5" />}
      >
        {(users) =>
          users.length === 0 ? (
            <Empty
              title={t("people.empty")}
              action={
                can("people") && (
                  <Button onClick={() => setAdding(true)}>
                    <Plus />
                    {t("people.addFirst")}
                  </Button>
                )
              }
            >
              {oidc ? t("people.emptySso") : t("people.emptyText")}
            </Empty>
          ) : (
            <ul className="divide-y border-y">
              <LazyRows rows={users} height={4.75}>
                {(user) => {
                  const own = nodesOf.get(user.id) ?? [];
                  const online = own.filter((n) => n.online).length;
                  const seen = own
                    .flatMap((n) => n.lastSeen ?? [])
                    .sort()
                    .at(-1);
                  const groups = groupsOf(policy, user).map(groupName);
                  return (
                    <li
                      key={user.id}
                      className="flex items-center gap-4 py-3.5"
                    >
                      <Avatar
                        name={personName(user)}
                        src={user.avatar}
                        className="size-10 text-base"
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className="truncate font-semibold"
                          title={personName(user)}
                        >
                          {personName(user)}
                          {user.displayName &&
                            !`${user.displayName} (`.startsWith(
                              `${user.name} (`,
                            ) && (
                              <span className="text-muted-foreground ml-2 font-normal">
                                {user.name}
                              </span>
                            )}
                        </p>
                        <p className="text-muted-foreground line-clamp-2 text-sm wrap-anywhere">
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
                      {!nodes ? (
                        <span className="text-muted-foreground shrink-0">
                          {devices.error ? (
                            t("people.unknownDevices")
                          ) : (
                            <Line className="w-20" />
                          )}
                        </span>
                      ) : own.length > 0 ? (
                        <Link
                          href={`/devices?person=${user.id}`}
                          className="hover:text-primary shrink-0 rounded-md text-right underline-offset-4 hover:underline"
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
                        <span className="text-muted-foreground shrink-0">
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
                            {can("people") && (
                              <DropdownMenuItem
                                onSelect={() => setInviting({ user })}
                              >
                                <LinkIcon />
                                {t("invite.invite")}
                              </DropdownMenuItem>
                            )}
                            {mayEditGroups && (
                              <DropdownMenuItem
                                onSelect={() => setGrouping(user)}
                              >
                                <Users />
                                {t("people.changeGroups")}
                              </DropdownMenuItem>
                            )}
                            {can("people") && user.provider === "local" && (
                              <DropdownMenuItem
                                onSelect={() => setRenaming(user)}
                              >
                                <Pencil />
                                {t("common.rename")}
                              </DropdownMenuItem>
                            )}
                            {can("people") && (
                              <DropdownMenuItem
                                variant="destructive"
                                // It has to say which devices go with the person.
                                disabled={!nodes}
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
                }}
              </LazyRows>
            </ul>
          )
        }
      </Loaded>
      {can("people") && <Invites />}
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
      {inviting && (
        <InviteDialog
          user={inviting.user}
          users={users.data ?? []}
          onClose={() => setInviting(null)}
          onCreated={setInvite}
        />
      )}
      {invite && (
        <InviteLink
          invite={invite}
          sso={oidc}
          onClose={() => setInvite(null)}
        />
      )}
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
  const i18n = useI18n();
  const { t } = i18n;
  const utils = api.useUtils();
  const create = api.users.create.useMutation({
    onSuccess: () => utils.users.list.invalidate(),
  });
  const [form, setForm] = useState({ name: "", displayName: "", email: "" });
  const field = (key: keyof typeof form) => ({
    id: `person-${key}`,
    value: form[key],
    onValue: (value: string) => setForm({ ...form, [key]: value }),
  });
  const problems = {
    name: problemWith(form.name.trim(), USER_NAME, "errors.userName", i18n),
    email: problemWith(form.email.trim(), EMAIL, "errors.email", i18n),
  };
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={t("people.add")}
      submit={t("common.add")}
      disabled={!form.name.trim() || !!problems.name || !!problems.email}
      onSubmit={() =>
        create.mutateAsync({
          name: form.name,
          displayName: form.displayName || undefined,
          email: form.email || undefined,
        })
      }
    >
      <TextField
        {...field("name")}
        label={t("common.username")}
        help={t("people.usernameHelp")}
        problem={problems.name}
        autoFocus
        autoCapitalize="none"
        spellCheck={false}
      />
      <TextField {...field("displayName")} label={t("people.displayName")} />
      <TextField
        {...field("email")}
        label={t("people.email")}
        problem={problems.email}
        type="email"
      />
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
  const { policy, text, sources, commit } = usePolicy();
  const known = useProviderGroups().some((p) => p.user.id === user.id);
  const [chosen, setChosen] = useState(() => groupsOf(policy, user));
  const [added, setAdded] = useState("");
  const [created, setCreated] = useState<string[]>([]);
  const name = added.trim().toLowerCase();
  const valid = LABEL.test(name);
  const { error, on } = useFieldError(
    name && !valid ? t("groups.nameRules") : null,
  );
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
                  disabled={known && sources.has(key)}
                  onCheckedChange={(on) =>
                    setChosen(
                      on === true
                        ? [...chosen, key]
                        : chosen.filter((k) => k !== key),
                    )
                  }
                />
                <span className="min-w-0 truncate">{groupName(key)}</span>
                {known && sources.has(key) && (
                  <span className="text-muted-foreground text-sm">
                    {t("groups.decidedThere")}
                  </span>
                )}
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
          aria-invalid={error !== null}
          {...on}
          onChange={(e) => setAdded(e.target.value)}
          onKeyDown={(e) => {
            on.onKeyDown(e);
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
      {error && <FieldError>{error}</FieldError>}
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
  const i18n = useI18n();
  const { t } = i18n;
  const utils = api.useUtils();
  const { text, editable, save } = usePolicy();
  const rename = api.users.rename.useMutation();
  const [name, setName] = useState(user.name);
  const problem = problemWith(name.trim(), USER_NAME, "errors.userName", i18n);
  const renamed = renameSelector(text, `${user.name}@`, `${name.trim()}@`);
  const used = text.includes(`"${user.name}@`);
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={t("common.renameItem", { name: user.name })}
      submit={t("common.rename")}
      disabled={!name.trim() || !!problem || name.trim() === user.name}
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
      <TextField
        id="rename-person"
        label={t("common.username")}
        problem={problem}
        autoFocus
        autoCapitalize="none"
        spellCheck={false}
        value={name}
        onValue={setName}
      />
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
  const i18n = useI18n();
  const { t, listing } = i18n;
  const utils = api.useUtils();
  const [step, setStep] = useState({ at: 0, n: 0, name: "" });
  // The dialog says what went wrong, once for all of them.
  const quiet = { meta: { quiet: true } };
  const remove = api.users.delete.useMutation(quiet);
  const removeNode = api.nodes.delete.useMutation(quiet);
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
      progress={
        step.n > 1 && (
          <Progress at={step.at} of={step.n}>
            {t("people.removing", { ...step, at: step.at + 1 })}
          </Progress>
        )
      }
      onConfirm={async () => {
        if (!user) return;
        const why = (error: unknown) =>
          explainFailure(error as Problem, i18n).text;
        try {
          // Headscale only deletes people without devices. If some of them
          // cannot be removed, the dialog stays open with the ones left over.
          const failed = await inTurn(nodes, ({ id, name }, index) => {
            setStep({ at: index, n: nodes.length, name });
            return removeNode.mutateAsync({ node: { id, name } });
          });
          if (failed.length === nodes.length && failed[0])
            throw failed[0].error;
          if (failed[0])
            throw new Error(
              t("people.removedPartly", {
                done: nodes.length - failed.length,
                n: nodes.length,
                failed: failed.length,
                names: listing(failed.map((f) => f.item.name)),
                reason: why(failed[0].error),
              }),
            );
          await remove
            .mutateAsync({ user: { id: user.id, name: user.name } })
            .catch((error: unknown) => {
              throw nodes.length
                ? new Error(
                    t("people.removedOnlyDevices", { reason: why(error) }),
                  )
                : error;
            });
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
