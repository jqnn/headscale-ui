"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { count, listing } from "~/lib/format";
import { isCidr, isIp } from "~/lib/ip";
import { tagName } from "~/lib/nodes";
import { isUsed, removeAt, setAt, strings } from "~/lib/policy/model";
import { Confirm } from "../app/confirm";
import { FormDialog, FormRow } from "../app/form-dialog";
import { Section } from "../app/page";
import { useSelectorText } from "./selector";
import { SelectorList } from "./selector-list";
import { useNetwork, usePolicy, useTags } from "./use-policy";

type Entry = { key: string; members: string[] };
type Removal = {
  path: (string | number)[];
  title: string;
  text: string;
  done: string;
};

export function Groups({ editable }: { editable: boolean }) {
  const { policy, text, commit } = usePolicy();
  const { nodes } = useNetwork();
  const { known } = useTags();
  const words = useSelectorText("src");
  const [group, setGroup] = useState<Entry | null>(null);
  const [tag, setTag] = useState<Entry | null>(null);
  const [host, setHost] = useState<{ name: string; address: string } | null>(
    null,
  );
  const [route, setRoute] = useState<Entry | null>(null);
  const [removal, setRemoval] = useState<Removal | null>(null);

  const groups = Object.entries(policy.groups ?? {});
  const hosts = Object.entries(policy.hosts ?? {});
  const auto = Object.entries(policy.autoApprovers?.routes ?? {});
  const autoExit = strings(policy.autoApprovers?.exitNode);
  const names = (list: string[]) =>
    list.length ? listing(list.map(words)) : "Niemand";

  return (
    <div className="-mt-2">
      <Section
        className="border-t-0"
        title="Gruppen"
        description="Fasse Personen zusammen, um sie in Regeln gemeinsam zu nennen."
        action={
          editable && (
            <Button
              variant="outline"
              onClick={() => setGroup({ key: "", members: [] })}
            >
              <Plus />
              Gruppe anlegen
            </Button>
          )
        }
      >
        <Entries
          editable={editable}
          entries={groups.map(([key, members]) => ({
            key,
            title: key.replace(/^group:/, ""),
            text: names(strings(members)),
            edit: () => setGroup({ key, members: strings(members) }),
            blocked: isUsed(policy, key) && "Wird in Regeln benutzt",
            remove: () =>
              setRemoval({
                path: ["groups", key],
                title: `Gruppe ${key.replace(/^group:/, "")} entfernen?`,
                text: "Die Personen selbst bleiben.",
                done: "Gruppe entfernt.",
              }),
          }))}
        />
      </Section>

      <Section
        title="Tags"
        description="Ein Tag sagt, wofür ein Gerät da ist. Geräte mit Tag gehören niemandem persönlich."
        action={
          editable && (
            <Button
              variant="outline"
              onClick={() => setTag({ key: "", members: [] })}
            >
              <Plus />
              Tag anlegen
            </Button>
          )
        }
      >
        <Entries
          editable={editable}
          entries={known.map((key) => {
            const used = nodes.filter((n) => n.tags.includes(key)).length;
            const owners = strings(policy.tagOwners?.[key]);
            return {
              key,
              title: tagName(key),
              text: `${used ? count(used, "Gerät", "Geräte") : "Kein Gerät"}. ${
                owners.length
                  ? `Vergeben dürfen ihn auch: ${names(owners)}.`
                  : "Vergeben nur Admins."
              }`,
              edit: () => setTag({ key, members: owners }),
              blocked:
                (used > 0 && "Geräte tragen diesen Tag") ||
                (isUsed(policy, key) && "Wird in Regeln benutzt"),
              remove: () =>
                setRemoval({
                  path: ["tagOwners", key],
                  title: `Tag ${tagName(key)} entfernen?`,
                  text: "Danach kann ihn kein Gerät mehr bekommen.",
                  done: "Tag entfernt.",
                }),
            };
          })}
        />
      </Section>

      <Section
        title="Benannte Adressen"
        description="Gib einer Adresse oder einem Netz einen Namen, damit Regeln lesbar bleiben."
        action={
          editable && (
            <Button
              variant="outline"
              onClick={() => setHost({ name: "", address: "" })}
            >
              <Plus />
              Adresse benennen
            </Button>
          )
        }
      >
        <Entries
          editable={editable}
          entries={hosts.map(([name, address]) => ({
            key: name,
            title: name,
            text: String(address),
            edit: () => setHost({ name, address: String(address) }),
            blocked: isUsed(policy, name) && "Wird in Regeln benutzt",
            remove: () =>
              setRemoval({
                path: ["hosts", name],
                title: `${name} entfernen?`,
                text: "Die Adresse selbst bleibt erreichbar.",
                done: "Benannte Adresse entfernt.",
              }),
          }))}
        />
      </Section>

      <Section
        title="Ohne Nachfrage freigeben"
        description="Bietet ein Gerät ein Netz oder einen Exit-Node an, musst du das sonst einzeln erlauben."
        action={
          editable && (
            <Button
              variant="outline"
              onClick={() => setRoute({ key: "", members: [] })}
            >
              <Plus />
              Netz hinzufügen
            </Button>
          )
        }
      >
        <Entries
          editable={editable}
          entries={[
            {
              key: "exit",
              title: "Exit-Nodes",
              text: names(autoExit),
              edit: () => setRoute({ key: "exit", members: autoExit }),
            },
            ...auto.map(([key, members]) => ({
              key,
              title: key,
              text: names(strings(members)),
              edit: () => setRoute({ key, members: strings(members) }),
              remove: () =>
                setRemoval({
                  path: ["autoApprovers", "routes", key],
                  title: `${key} nicht mehr automatisch erlauben?`,
                  text: "Bereits erlaubte Freigaben bleiben bestehen.",
                  done: "Automatische Freigabe entfernt.",
                }),
            })),
          ]}
        />
      </Section>

      {group && (
        <MembersDialog
          title={group.key ? `Gruppe ${group.key.slice(6)}` : "Gruppe anlegen"}
          label="Wer gehört dazu?"
          prefix="group:"
          entry={group}
          taken={groups.map(([k]) => k)}
          placeholder="familie"
          onClose={() => setGroup(null)}
          onSave={(key, members) =>
            commit(setAt(text, ["groups", key], members), "Gruppe gespeichert.")
          }
        />
      )}
      {tag && (
        <MembersDialog
          title={tag.key ? `Tag ${tagName(tag.key)}` : "Tag anlegen"}
          label="Wer darf ihn neben Admins vergeben?"
          prefix="tag:"
          entry={tag}
          taken={known}
          placeholder="server"
          optional
          onClose={() => setTag(null)}
          onSave={(key, members) =>
            commit(setAt(text, ["tagOwners", key], members), "Tag gespeichert.")
          }
        />
      )}
      {host && (
        <HostDialog
          host={host}
          onClose={() => setHost(null)}
          onSave={(name, address) =>
            commit(
              setAt(text, ["hosts", name], address),
              "Adresse gespeichert.",
            )
          }
        />
      )}
      {route && (
        <RouteDialog
          entry={route}
          onClose={() => setRoute(null)}
          onSave={(key, members) =>
            commit(
              setAt(
                text,
                key === "exit"
                  ? ["autoApprovers", "exitNode"]
                  : ["autoApprovers", "routes", key],
                members,
              ),
              "Automatische Freigabe gespeichert.",
            )
          }
        />
      )}
      <Confirm
        open={removal !== null}
        onOpenChange={() => setRemoval(null)}
        title={removal?.title ?? ""}
        confirm="Entfernen"
        destructive
        onConfirm={async () => {
          if (removal) await commit(removeAt(text, removal.path), removal.done);
        }}
      >
        {removal?.text}
      </Confirm>
    </div>
  );
}

function Entries({
  entries,
  editable,
}: {
  editable: boolean;
  entries: {
    key: string;
    title: string;
    text: string;
    edit: () => void;
    remove?: () => void;
    blocked?: string | false;
  }[];
}) {
  if (!entries.length) return null;
  return (
    <ul className="divide-y">
      {entries.map((e) => (
        <li key={e.key} className="flex min-h-14 items-center gap-2 py-2">
          <span className="min-w-0 flex-1">
            <span className="block font-medium break-all">{e.title}</span>
            <span className="text-muted-foreground block text-sm">
              {e.text}
            </span>
          </span>
          {editable && (
            <>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`${e.title} ändern`}
                onClick={e.edit}
              >
                <Pencil />
              </Button>
              {e.remove && (
                // Gesperrte Knöpfe zeigen keinen Hinweis, deshalb hängt er am Rahmen.
                <span title={e.blocked || undefined}>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`${e.title} entfernen`}
                    aria-description={e.blocked || undefined}
                    disabled={!!e.blocked}
                    onClick={e.remove}
                  >
                    <Trash2 />
                  </Button>
                </span>
              )}
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

function MembersDialog({
  title,
  label,
  prefix,
  entry,
  taken,
  placeholder,
  optional,
  onClose,
  onSave,
}: {
  title: string;
  label: string;
  prefix: "group:" | "tag:";
  entry: Entry;
  taken: string[];
  placeholder: string;
  optional?: boolean;
  onClose: () => void;
  onSave: (key: string, members: string[]) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [members, setMembers] = useState(entry.members);
  const key = entry.key || `${prefix}${name.trim().toLowerCase()}`;
  const valid =
    entry.key !== "" || /^[a-z][a-z0-9-]*$/.test(name.trim().toLowerCase());
  const exists = !entry.key && taken.includes(key);
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={title}
      submit={entry.key ? "Speichern" : "Anlegen"}
      disabled={!valid || exists || (!optional && !members.length)}
      onSubmit={() => onSave(key, members)}
    >
      {!entry.key && (
        <FormRow
          label="Name"
          htmlFor="entry-name"
          help={
            exists
              ? "Den Namen gibt es schon."
              : "Beginnt mit einem Buchstaben, danach Buchstaben, Ziffern und Bindestriche."
          }
        >
          <Input
            id="entry-name"
            autoFocus
            autoCapitalize="none"
            spellCheck={false}
            placeholder={placeholder}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </FormRow>
      )}
      <FormRow label={label}>
        <SelectorList
          label={label}
          side={prefix === "group:" ? "user" : "person"}
          value={members}
          onChange={setMembers}
        />
      </FormRow>
    </FormDialog>
  );
}

function HostDialog({
  host,
  onClose,
  onSave,
}: {
  host: { name: string; address: string };
  onClose: () => void;
  onSave: (name: string, address: string) => Promise<void>;
}) {
  const [name, setName] = useState(host.name);
  const [address, setAddress] = useState(host.address);
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={host.name ? `${host.name} ändern` : "Adresse benennen"}
      submit="Speichern"
      disabled={
        !/^[a-zA-Z][a-zA-Z0-9-]*$/.test(name.trim()) ||
        !(isIp(address.trim()) || isCidr(address.trim()))
      }
      onSubmit={() => onSave(name.trim(), address.trim())}
    >
      {!host.name && (
        <FormRow label="Name" htmlFor="host-name">
          <Input
            id="host-name"
            autoFocus
            autoCapitalize="none"
            placeholder="heimnetz"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </FormRow>
      )}
      <FormRow label="Adresse oder Bereich" htmlFor="host-address">
        <Input
          id="host-address"
          placeholder="192.168.178.0/24"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
        />
      </FormRow>
    </FormDialog>
  );
}

function RouteDialog({
  entry,
  onClose,
  onSave,
}: {
  entry: Entry;
  onClose: () => void;
  onSave: (key: string, members: string[]) => Promise<void>;
}) {
  const [route, setRoute] = useState(entry.key);
  const [members, setMembers] = useState(entry.members);
  const exit = entry.key === "exit";
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={
        exit ? "Exit-Nodes automatisch erlauben" : "Netz automatisch erlauben"
      }
      submit="Speichern"
      disabled={!exit && (!isCidr(route.trim()) || !members.length)}
      onSubmit={() => onSave(route.trim(), members)}
    >
      {!exit && (
        <FormRow
          label="Netz"
          htmlFor="auto-route"
          help="Gilt auch für kleinere Netze innerhalb dieses Bereichs."
        >
          <Input
            id="auto-route"
            autoFocus={!entry.key}
            readOnly={entry.key !== ""}
            placeholder="192.168.178.0/24"
            value={route}
            onChange={(e) => setRoute(e.target.value)}
          />
        </FormRow>
      )}
      <FormRow label="Auf Geräten von">
        <SelectorList
          label="Auf Geräten von"
          side="approver"
          value={members}
          onChange={setMembers}
        />
      </FormRow>
    </FormDialog>
  );
}
