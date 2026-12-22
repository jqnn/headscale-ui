"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";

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
  const { t, listing } = useI18n();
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
    list.length ? listing(list.map(words)) : t("common.nobody");

  return (
    <div className="-mt-2">
      <Section
        className="border-t-0"
        title={t("groups.title")}
        description={t("groups.text")}
        action={
          editable && (
            <Button
              variant="outline"
              onClick={() => setGroup({ key: "", members: [] })}
            >
              <Plus />
              {t("groups.add")}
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
            blocked: isUsed(policy, key) && t("groups.used"),
            remove: () =>
              setRemoval({
                path: ["groups", key],
                title: t("groups.removeAsk", {
                  name: key.replace(/^group:/, ""),
                }),
                text: t("groups.removeText"),
                done: t("groups.removed"),
              }),
          }))}
        />
      </Section>

      <Section
        title={t("groups.tags")}
        description={t("groups.tagsText")}
        action={
          editable && (
            <Button
              variant="outline"
              onClick={() => setTag({ key: "", members: [] })}
            >
              <Plus />
              {t("groups.addTag")}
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
              text: `${used ? t("common.devices", { n: used }) : t("common.noDevice")}. ${owners.length ? t("groups.ownersToo", { names: names(owners) }) : t("groups.ownersAdmins")}`,
              edit: () => setTag({ key, members: owners }),
              blocked:
                (used > 0 && t("groups.tagWorn")) ||
                (isUsed(policy, key) && t("groups.used")),
              remove: () =>
                setRemoval({
                  path: ["tagOwners", key],
                  title: t("groups.removeTagAsk", { name: tagName(key) }),
                  text: t("groups.removeTagText"),
                  done: t("groups.tagRemoved"),
                }),
            };
          })}
        />
      </Section>

      <Section
        title={t("groups.hosts")}
        description={t("groups.hostsText")}
        action={
          editable && (
            <Button
              variant="outline"
              onClick={() => setHost({ name: "", address: "" })}
            >
              <Plus />
              {t("groups.addHost")}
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
            blocked: isUsed(policy, name) && t("groups.used"),
            remove: () =>
              setRemoval({
                path: ["hosts", name],
                title: t("common.removeAsk", { name }),
                text: t("groups.removeHostText"),
                done: t("groups.hostRemoved"),
              }),
          }))}
        />
      </Section>

      <Section
        title={t("groups.auto")}
        description={t("groups.autoText")}
        action={
          editable && (
            <Button
              variant="outline"
              onClick={() => setRoute({ key: "", members: [] })}
            >
              <Plus />
              {t("groups.addRoute")}
            </Button>
          )
        }
      >
        <Entries
          editable={editable}
          entries={[
            {
              key: "exit",
              title: t("groups.exitNodes"),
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
                  title: t("groups.removeAutoAsk", { name: key }),
                  text: t("groups.removeAutoText"),
                  done: t("groups.autoRemoved"),
                }),
            })),
          ]}
        />
      </Section>

      {group && (
        <MembersDialog
          title={
            group.key
              ? t("groups.groupName", { name: group.key.slice(6) })
              : t("groups.add")
          }
          label={t("groups.members")}
          prefix="group:"
          entry={group}
          taken={groups.map(([k]) => k)}
          placeholder={t("groups.groupPlaceholder")}
          onClose={() => setGroup(null)}
          onSave={(key, members) =>
            commit(setAt(text, ["groups", key], members), t("groups.saved"))
          }
        />
      )}
      {tag && (
        <MembersDialog
          title={
            tag.key
              ? t("groups.tagTitle", { name: tagName(tag.key) })
              : t("groups.addTag")
          }
          label={t("groups.tagOwners")}
          prefix="tag:"
          entry={tag}
          taken={known}
          placeholder="server"
          optional
          onClose={() => setTag(null)}
          onSave={(key, members) =>
            commit(
              setAt(text, ["tagOwners", key], members),
              t("groups.tagSaved"),
            )
          }
        />
      )}
      {host && (
        <HostDialog
          host={host}
          onClose={() => setHost(null)}
          onSave={(name, address) =>
            commit(setAt(text, ["hosts", name], address), t("groups.hostSaved"))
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
              t("groups.autoSaved"),
            )
          }
        />
      )}
      <Confirm
        open={removal !== null}
        onOpenChange={() => setRemoval(null)}
        title={removal?.title ?? ""}
        confirm={t("common.remove")}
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
  const { t } = useI18n();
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
                aria-label={t("common.changeItem", { name: e.title })}
                onClick={e.edit}
              >
                <Pencil />
              </Button>
              {e.remove && (
                // Disabled buttons do not show a tooltip, so it is attached to
                // the wrapper.
                <span title={e.blocked || undefined}>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t("common.removeItem", { name: e.title })}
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
  const { t } = useI18n();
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
      submit={entry.key ? t("common.save") : t("common.create")}
      disabled={!valid || exists || (!optional && !members.length)}
      onSubmit={() => onSave(key, members)}
    >
      {!entry.key && (
        <FormRow
          label={t("common.name")}
          htmlFor="entry-name"
          help={exists ? t("groups.nameTaken") : t("groups.nameRules")}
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
  const { t } = useI18n();
  const [name, setName] = useState(host.name);
  const [address, setAddress] = useState(host.address);
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={
        host.name
          ? t("common.changeItem", { name: host.name })
          : t("groups.addHost")
      }
      submit={t("common.save")}
      disabled={
        !/^[a-zA-Z][a-zA-Z0-9-]*$/.test(name.trim()) ||
        !(isIp(address.trim()) || isCidr(address.trim()))
      }
      onSubmit={() => onSave(name.trim(), address.trim())}
    >
      {!host.name && (
        <FormRow label={t("common.name")} htmlFor="host-name">
          <Input
            id="host-name"
            autoFocus
            autoCapitalize="none"
            placeholder={t("groups.hostPlaceholder")}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </FormRow>
      )}
      <FormRow label={t("groups.hostAddress")} htmlFor="host-address">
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
  const { t } = useI18n();
  const [route, setRoute] = useState(entry.key);
  const [members, setMembers] = useState(entry.members);
  const exit = entry.key === "exit";
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={exit ? t("groups.autoExit") : t("groups.autoRoute")}
      submit={t("common.save")}
      disabled={!exit && (!isCidr(route.trim()) || !members.length)}
      onSubmit={() => onSave(route.trim(), members)}
    >
      {!exit && (
        <FormRow
          label={t("groups.network")}
          htmlFor="auto-route"
          help={t("groups.networkHelp")}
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
      <FormRow label={t("groups.onDevicesOf")}>
        <SelectorList
          label={t("groups.onDevicesOf")}
          side="approver"
          value={members}
          onChange={setMembers}
        />
      </FormRow>
    </FormDialog>
  );
}
