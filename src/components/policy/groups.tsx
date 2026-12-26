"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { isCidr, isIp } from "~/lib/ip";
import { personName, tagName } from "~/lib/nodes";
import { matchesUser } from "~/lib/policy/evaluate";
import { groupName } from "~/lib/policy/groups";
import { removeAt, setAt, strings, usesOf, type Use } from "~/lib/policy/model";
import { followSources, withSource, type Known } from "~/lib/policy/sources";
import { LABEL, problemWith } from "~/lib/validate";
import { Confirm } from "../app/confirm";
import { FormDialog, FormRow, TextField } from "../app/form-dialog";
import { Section } from "../app/page";
import { InUse } from "./in-use";
import { useSelectorText } from "./selector";
import { SelectorList } from "./selector-list";
import {
  useNetworkQuery,
  usePolicy,
  useProviderGroups,
  useTags,
} from "./use-policy";

type Entry = {
  key: string;
  members: string[];
  /** The group at the identity provider that it follows. */
  source?: string;
};
type Removal = {
  /** What it is called while something still uses it. */
  name?: string;
  path: (string | number)[];
  title: string;
  text: string;
  done: string;
};

export function Groups({ editable }: { editable: boolean }) {
  const { t, listing } = useI18n();
  const { policy, text, bans, sources, commit } = usePolicy();
  const people = useProviderGroups();
  const nodes = useNetworkQuery().data?.nodes;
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
  // Looked up only now: for every entry in every render would be too much.
  const entry = String(removal?.path.at(-1));
  const uses = removal?.name ? usesOf(policy, entry, bans) : [];
  const worn =
    removal?.path[0] === "tagOwners"
      ? { tag: entry, nodes: nodes?.filter((n) => n.tags.includes(entry)) }
      : undefined;
  const inUse = uses.length > 0 || !!worn?.nodes?.length;
  // Nobody knows yet whether a device has the tag.
  const blocked = inUse || (!!worn && !worn.nodes);
  const edit = (use: Use) => {
    setRemoval(null);
    if (use.kind === "group")
      setGroup({
        key: use.key,
        members: strings(policy.groups?.[use.key]),
        source: sources.get(use.key),
      });
    if (use.kind === "tag")
      setTag({ key: use.key, members: strings(policy.tagOwners?.[use.key]) });
    if (use.kind === "exit") setRoute({ key: "exit", members: autoExit });
    if (use.kind === "route")
      setRoute({
        key: use.key,
        members: strings(policy.autoApprovers?.routes?.[use.key]),
      });
  };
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
          entries={groups.map(([key, members]) => {
            const source = sources.get(key);
            const list = names(strings(members));
            return {
              key,
              title: groupName(key),
              text: source
                ? `${list}. ${t("groups.follows", { name: source })}`
                : list,
              edit: () => setGroup({ key, members: strings(members), source }),
              remove: () =>
                setRemoval({
                  name: t("groups.groupName", { name: groupName(key) }),
                  path: ["groups", key],
                  title: t("groups.removeAsk", { name: groupName(key) }),
                  text: t("groups.removeText"),
                  done: t("groups.removed"),
                }),
            };
          })}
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
            const used = nodes?.filter((n) => n.tags.includes(key)).length ?? 0;
            const count = !nodes
              ? t("people.unknownDevices")
              : used
                ? t("common.devices", { n: used })
                : t("common.noDevice");
            const owners = strings(policy.tagOwners?.[key]);
            return {
              key,
              title: tagName(key),
              text: `${count}. ${owners.length ? t("groups.ownersToo", { names: names(owners) }) : t("groups.ownersAdmins")}`,
              edit: () => setTag({ key, members: owners }),
              remove: () =>
                setRemoval({
                  name: t("groups.tagTitle", { name: tagName(key) }),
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
            remove: () =>
              setRemoval({
                name,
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
          people={people}
          onClose={() => setGroup(null)}
          onSave={(key, members, source) =>
            commit(
              followSources(
                withSource(setAt(text, ["groups", key], members), key, source),
                people,
              ),
              t("groups.saved"),
            )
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
      {removal && blocked && (
        <InUse
          title={
            inUse
              ? t("groups.inUse", { name: removal.name ?? "" })
              : removal.title
          }
          uses={uses}
          worn={worn}
          onEdit={edit}
          onClose={() => setRemoval(null)}
        />
      )}
      <Confirm
        open={removal !== null && !blocked}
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
  }[];
}) {
  const { t } = useI18n();
  if (!entries.length)
    return <p className="text-muted-foreground">{t("common.noneYet")}</p>;
  return (
    <ul className="divide-y">
      {entries.map((e) => (
        <li key={e.key} className="flex min-h-14 items-center gap-2 py-2">
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 font-medium wrap-anywhere">
              {e.title}
            </span>
            <span className="text-muted-foreground block text-sm wrap-anywhere">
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
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("common.removeItem", { name: e.title })}
                  onClick={e.remove}
                >
                  <Trash2 />
                </Button>
              )}
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

const NONE = "-";

function MembersDialog({
  title,
  label,
  prefix,
  entry,
  taken,
  placeholder,
  optional,
  people = [],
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
  /** Whom the identity provider can decide about. */
  people?: Known[];
  onClose: () => void;
  onSave: (key: string, members: string[], source?: string) => Promise<void>;
}) {
  const i18n = useI18n();
  const { t, listing } = i18n;
  const [name, setName] = useState("");
  const [members, setMembers] = useState(entry.members);
  const [source, setSource] = useState(entry.source);
  const offered = [
    ...new Set([
      ...people.flatMap((p) => p.groups),
      ...(entry.source ? [entry.source] : []),
    ]),
  ].sort();
  // With a group at the provider, it decides about everyone it knows.
  const decided = (member: string) =>
    !!source && people.some((p) => matchesUser(member, p.user));
  const own = members.filter((m) => !decided(m));
  const theirs = people.filter((p) => source && p.groups.includes(source));
  const key = entry.key || `${prefix}${name.trim().toLowerCase()}`;
  const problem = taken.includes(key)
    ? t("groups.nameTaken")
    : problemWith(name.trim().toLowerCase(), LABEL, "groups.nameRules", i18n);
  const valid = entry.key !== "" || (name.trim() !== "" && !problem);
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={title}
      submit={entry.key ? t("common.save") : t("common.create")}
      disabled={!valid || (!optional && !source && !members.length)}
      onSubmit={() => onSave(key, members, source)}
    >
      {!entry.key && (
        <TextField
          id="entry-name"
          label={t("common.name")}
          help={t("groups.nameRules")}
          problem={problem}
          autoFocus
          autoCapitalize="none"
          spellCheck={false}
          placeholder={placeholder}
          value={name}
          onValue={setName}
        />
      )}
      {offered.length > 0 && (
        <FormRow
          label={t("groups.source")}
          htmlFor="entry-source"
          help={source ? t("groups.sourceHelp") : undefined}
        >
          <Select
            value={source ? `=${source}` : NONE}
            onValueChange={(value) =>
              setSource(value === NONE ? undefined : value.slice(1))
            }
          >
            <SelectTrigger id="entry-source" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>{t("groups.sourceNone")}</SelectItem>
              {offered.map((group) => (
                <SelectItem key={group} value={`=${group}`}>
                  {group}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormRow>
      )}
      <FormRow
        label={label}
        help={
          source
            ? theirs.length
              ? t("groups.fromProvider", {
                  names: listing(theirs.map((p) => personName(p.user))),
                })
              : t("groups.nobodyThere")
            : undefined
        }
      >
        <SelectorList
          label={label}
          side={prefix === "group:" ? "user" : "person"}
          value={own}
          onChange={(next) => setMembers([...members.filter(decided), ...next])}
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
  const i18n = useI18n();
  const { t } = i18n;
  const [name, setName] = useState(host.name);
  const [address, setAddress] = useState(host.address);
  const problems = {
    name: problemWith(
      name.trim(),
      /^[a-zA-Z][a-zA-Z0-9-]*$/,
      "groups.nameRules",
      i18n,
    ),
    address: problemWith(
      address.trim(),
      (value) => isIp(value) || isCidr(value),
      "errors.address",
      i18n,
    ),
  };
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
        !name.trim() || !address.trim() || !!problems.name || !!problems.address
      }
      onSubmit={() => onSave(name.trim(), address.trim())}
    >
      {!host.name && (
        <TextField
          id="host-name"
          label={t("common.name")}
          problem={problems.name}
          autoFocus
          autoCapitalize="none"
          placeholder={t("groups.hostPlaceholder")}
          value={name}
          onValue={setName}
        />
      )}
      <TextField
        id="host-address"
        label={t("groups.hostAddress")}
        problem={problems.address}
        placeholder="192.168.178.0/24"
        value={address}
        onValue={setAddress}
      />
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
  const i18n = useI18n();
  const { t } = i18n;
  const [route, setRoute] = useState(entry.key);
  const [members, setMembers] = useState(entry.members);
  const exit = entry.key === "exit";
  const problem = problemWith(route.trim(), isCidr, "errors.range", i18n);
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={exit ? t("groups.autoExit") : t("groups.autoRoute")}
      submit={t("common.save")}
      disabled={!exit && (!route.trim() || !!problem || !members.length)}
      onSubmit={() => onSave(route.trim(), members)}
    >
      {!exit && (
        <TextField
          id="auto-route"
          label={t("groups.network")}
          help={t("groups.networkHelp")}
          problem={problem}
          autoFocus={!entry.key}
          readOnly={entry.key !== ""}
          placeholder="192.168.178.0/24"
          value={route}
          onValue={setRoute}
        />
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
