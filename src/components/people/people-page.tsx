"use client";

import { MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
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
import { Skeleton } from "~/components/ui/skeleton";
import { count, listing } from "~/lib/format";
import type { HsNode, HsUser } from "~/lib/headscale-types";
import { personName } from "~/lib/nodes";
import { renameSelector, strings } from "~/lib/policy/model";
import { userSelector } from "~/lib/policy/describe";
import { api } from "~/trpc/react";
import { Avatar } from "../app/avatar";
import { Confirm } from "../app/confirm";
import { FormDialog, FormRow } from "../app/form-dialog";
import { Empty, Notice, Page, PageHeader } from "../app/page";
import { useDraft } from "../config/draft";
import { usePolicy } from "../policy/use-policy";

export function PeoplePage() {
  const draft = useDraft();
  const { isAdmin } = draft;
  const users = api.users.list.useQuery();
  const nodes =
    api.nodes.list.useQuery(undefined, { refetchInterval: 15_000 }).data ?? [];
  const { policy } = usePolicy();
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<HsUser | null>(null);
  const [removing, setRemoving] = useState<HsUser | null>(null);
  const oidc = !!draft.get<string>("oidc.issuer");

  const groupsOf = (user: HsUser) =>
    Object.entries(policy.groups ?? {})
      .filter(([, members]) => strings(members).includes(userSelector(user)))
      .map(([name]) => name.replace(/^group:/, ""));

  return (
    <Page>
      <PageHeader
        title="Personen"
        description={
          oidc
            ? "Wer sich über deinen Identity Provider anmeldet, erscheint hier von selbst."
            : "Jedes Gerät gehört einer Person. So lässt sich der Zugriff pro Person regeln."
        }
        actions={
          isAdmin && (
            <Button onClick={() => setAdding(true)}>
              <Plus />
              Person hinzufügen
            </Button>
          )
        }
      />
      {users.error && <Notice tone="error">{users.error.message}</Notice>}
      {users.isPending && (
        <div className="space-y-3" aria-label="Lade Personen">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </div>
      )}
      {users.data?.length === 0 && (
        <Empty title="Noch keine Personen">
          Lege dich selbst als erste Person an. Danach kannst du deine Geräte
          hinzufügen.
        </Empty>
      )}
      {!!users.data?.length && (
        <ul className="divide-y border-y">
          {users.data.map((user) => {
            const own = nodes.filter(
              (n) => n.owner?.id === user.id && !n.tags.length,
            );
            const online = own.filter((n) => n.online).length;
            const groups = groupsOf(user);
            return (
              <li key={user.id} className="flex items-center gap-4 py-3.5">
                <Avatar name={personName(user)} className="size-10 text-base" />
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
                      user.provider === "oidc" && "über den Identity Provider",
                      groups.length > 0 && `in ${listing(groups)}`,
                    ]
                      .filter(Boolean)
                      .join(", ") || "Von Hand angelegt"}
                  </p>
                </div>
                {own.length > 0 ? (
                  <Link
                    href={`/geraete?suche=${encodeURIComponent(user.name)}`}
                    className="hover:text-primary rounded-md text-right underline-offset-4 hover:underline"
                  >
                    {count(own.length, "Gerät", "Geräte")}
                    <span className="text-muted-foreground block text-sm">
                      {online === own.length
                        ? "alle online"
                        : `${online} online`}
                    </span>
                  </Link>
                ) : (
                  <span className="text-muted-foreground">Kein Gerät</span>
                )}
                {isAdmin && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`${personName(user)} bearbeiten`}
                      >
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {user.provider === "local" && (
                        <DropdownMenuItem onSelect={() => setRenaming(user)}>
                          <Pencil />
                          Umbenennen
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem
                        variant="destructive"
                        onSelect={() => setRemoving(user)}
                      >
                        <Trash2 />
                        Entfernen
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!oidc && isAdmin && draft.state?.file && (
        <p className="text-muted-foreground mt-6">
          Mit einem Identity Provider melden sich alle selbst an, zum Beispiel
          über Authentik, Keycloak oder Google.{" "}
          <Link
            href="/einstellungen/anmeldung"
            className="text-foreground rounded underline underline-offset-3"
          >
            Anmeldung einrichten
          </Link>
        </p>
      )}

      {adding && <AddPerson onClose={() => setAdding(false)} />}
      {renaming && (
        <RenamePerson user={renaming} onClose={() => setRenaming(null)} />
      )}
      <RemovePerson
        user={removing}
        nodes={nodes.filter(
          (n) => n.owner?.id === removing?.id && !n.tags.length,
        )}
        onClose={() => setRemoving(null)}
      />
    </Page>
  );
}

function AddPerson({ onClose }: { onClose: () => void }) {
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
      title="Person hinzufügen"
      submit="Hinzufügen"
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
        label="Benutzername"
        htmlFor="person-name"
        help="Kurz und eindeutig, zum Beispiel mira."
      >
        <Input
          {...field("name")}
          autoFocus
          autoCapitalize="none"
          spellCheck={false}
        />
      </FormRow>
      <FormRow label="Angezeigter Name (optional)" htmlFor="person-displayName">
        <Input {...field("displayName")} />
      </FormRow>
      <FormRow label="E-Mail (optional)" htmlFor="person-email">
        <Input {...field("email")} type="email" />
      </FormRow>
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
  const utils = api.useUtils();
  const { text, writable, save } = usePolicy();
  const rename = api.users.rename.useMutation();
  const [name, setName] = useState(user.name);
  const renamed = renameSelector(text, `${user.name}@`, `${name.trim()}@`);
  const used = text.includes(`"${user.name}@`);
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={`${user.name} umbenennen`}
      submit="Umbenennen"
      disabled={!name.trim() || name.trim() === user.name}
      description={
        used
          ? writable
            ? "Die Zugriffsregeln werden gleich mit angepasst."
            : "Achtung: Die Zugriffsregeln stehen in einer Datei und nennen noch den alten Namen. Passe sie dort an."
          : undefined
      }
      onSubmit={async () => {
        await rename.mutateAsync({
          user: { id: user.id, name: user.name },
          name,
        });
        if (used && writable) await save(renamed);
        await utils.invalidate();
      }}
    >
      <FormRow label="Benutzername" htmlFor="rename-person">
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
  const utils = api.useUtils();
  const remove = api.users.delete.useMutation();
  const removeNode = api.nodes.delete.useMutation();
  const name = user ? personName(user) : "";
  return (
    <Confirm
      open={user !== null}
      onOpenChange={onClose}
      title={`${name} entfernen?`}
      confirm={
        nodes.length
          ? `Mit ${count(nodes.length, "Gerät", "Geräten")} entfernen`
          : "Entfernen"
      }
      destructive
      onConfirm={async () => {
        if (!user) return;
        try {
          // Headscale löscht nur Personen ohne Geräte.
          for (const { id, name } of nodes)
            await removeNode.mutateAsync({ node: { id, name } });
          await remove.mutateAsync({ user: { id: user.id, name: user.name } });
          toast.success(`${name} ist entfernt.`);
        } finally {
          await utils.invalidate();
        }
      }}
    >
      {nodes.length
        ? `${listing(nodes.map((n) => n.name))} ${nodes.length === 1 ? "verliert" : "verlieren"} sofort den Zugang und ${nodes.length === 1 ? "muss" : "müssen"} neu hinzugefügt werden.`
        : "Die Person hat keine Geräte. Ihre Beitrittsschlüssel werden mit entfernt."}
    </Confirm>
  );
}
