"use client";

import { MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Switch } from "~/components/ui/switch";
import { checkRecord } from "~/lib/config/document";
import type { DnsRecord } from "~/lib/config/records";
import {
  fullName,
  ownNames,
  providerOf,
  PROVIDERS,
  recordsFor,
  type OwnName,
} from "~/lib/dns";
import { cn } from "~/lib/utils";
import { api } from "~/trpc/react";
import { ChoiceCards } from "../app/choice";
import { FormDialog, FormRow } from "../app/form-dialog";
import { Page, PageHeader, Section } from "../app/page";
import { useCan } from "../app/viewer";
import { useDraft } from "../config/draft";
import { ConfigGate } from "../config/gate";
import { ListInput } from "../config/list-input";
import { OptionGroups } from "../config/option-field";
import { useNetwork } from "../policy/use-policy";

export function DnsPage() {
  const { t } = useI18n();
  return (
    <Page>
      <PageHeader title={t("nav.dns")} description={t("dns.description")} />
      <ConfigGate>
        <MagicDns />
        <Resolvers />
        <OwnNames />
        <SplitDns />
        <SearchDomains />
        <OptionGroups section="dns" only={["certificates"]} />
      </ConfigGate>
    </Page>
  );
}

function Problem({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="text-destructive mt-2 text-sm">
      {text}
    </p>
  ) : null;
}

function MagicDns() {
  const { t } = useI18n();
  const draft = useDraft();
  const { nodes } = useNetwork();
  const on = draft.get<boolean>("dns.magic_dns");
  const domain = draft.get<string>("dns.base_domain") ?? "";
  const example = nodes[0];
  return (
    <Section
      title={<label htmlFor="magic">{t("dns.magic")}</label>}
      description={
        example && domain
          ? t("dns.magicExample", {
              address: example.addresses[0] ?? "",
              name: `${example.name}.${domain}`,
            })
          : t("dns.magicText")
      }
      action={
        <Switch
          id="magic"
          checked={on}
          disabled={!draft.mayEdit("dns")}
          onCheckedChange={(next) => draft.set("dns.magic_dns", next)}
        />
      }
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label htmlFor="domain">{t("dns.domain")}</label>
        <Input
          id="domain"
          className="w-64"
          placeholder={t("dns.domainPlaceholder")}
          autoCapitalize="none"
          spellCheck={false}
          disabled={!draft.mayEdit("dns")}
          aria-invalid={draft.problem("dns.base_domain") !== null}
          value={domain}
          onChange={(e) =>
            draft.set("dns.base_domain", e.target.value.trim().toLowerCase())
          }
        />
      </div>
      <Problem
        text={
          draft.problem("dns.base_domain") ?? draft.problem("dns.magic_dns")
        }
      />
    </Section>
  );
}

function Resolvers() {
  const { t } = useI18n();
  const draft = useDraft();
  const servers = draft.get<string[]>("dns.nameservers.global") ?? [];
  const provider = providerOf(servers);
  const [own, setOwn] = useState(false);
  const choice = own ? "own" : (provider?.id ?? "own");
  return (
    <Section title={t("dns.resolvers")}>
      <ChoiceCards
        label={t("dns.resolvers")}
        value={choice}
        disabled={!draft.mayEdit("dns")}
        onChange={(next) => {
          const preset = PROVIDERS.find((p) => p.id === next);
          setOwn(!preset);
          if (preset) draft.set("dns.nameservers.global", [...preset.servers]);
        }}
        choices={[
          ...PROVIDERS.map((p) => ({
            value: p.id,
            title: p.title,
            text: t(p.text),
          })),
          {
            value: "own",
            title: t("dns.ownServers"),
            text: t("dns.ownServersText"),
          },
        ]}
      />
      {choice === "own" && (
        <div className="mt-4">
          <ListInput
            sortable
            label={t("dns.servers")}
            item="ip-or-url"
            placeholder="192.168.178.2"
            value={servers}
            disabled={!draft.mayEdit("dns")}
            onChange={(next) => draft.set("dns.nameservers.global", next)}
          />
        </div>
      )}
      <Problem text={draft.problem("dns.nameservers.global")} />
      <div className="mt-5 flex items-start justify-between gap-6">
        <label htmlFor="override">{t("dns.override")}</label>
        <Switch
          id="override"
          checked={draft.get<boolean>("dns.override_local_dns")}
          disabled={!draft.mayEdit("dns")}
          onCheckedChange={(next) => draft.set("dns.override_local_dns", next)}
        />
      </div>
      <Problem text={draft.problem("dns.override_local_dns")} />
    </Section>
  );
}

function OwnNames() {
  const i18n = useI18n();
  const { t } = i18n;
  const draft = useDraft();
  const { nodes } = useNetwork();
  const utils = api.useUtils();
  const saveRecords = api.config.saveRecords.useMutation({
    onSuccess: () => utils.config.get.invalidate(),
  });
  const prepare = api.config.prepareRecordsFile.useMutation({
    onSuccess: (changes) => draft.setMany(changes),
  });
  const [editing, setEditing] = useState<OwnName | "new" | null>(null);

  const store = draft.state?.file?.records;
  // The switch to a file is queued but has not been applied yet.
  const moving = draft.isChanged("dns.extra_records_path");
  const file = store?.store === "file" ? store : null;
  const config = draft.get<unknown>("dns.extra_records");
  const records = file
    ? file.records
    : Array.isArray(config)
      ? (config as DnsRecord[])
      : [];
  const names = ownNames(records, nodes, i18n);
  const can = useCan();
  const strict = draft.state?.generation === "0.30";
  const editable =
    can("network") && !moving && (file ? file.writable : draft.mayEdit("dns"));

  const save = async (next: DnsRecord[]) => {
    if (!file) return draft.set("dns.extra_records", next);
    await saveRecords.mutateAsync({ records: next });
    toast.success(t("dns.nameSaved"));
  };

  return (
    <Section
      title={t("dns.names")}
      description={t("dns.namesText")}
      action={
        editable && (
          <Button variant="outline" onClick={() => setEditing("new")}>
            <Plus />
            {t("dns.addName")}
          </Button>
        )
      }
    >
      {names.length > 0 && (
        <ul className="divide-y">
          {names.map((entry) => (
            <li
              key={entry.name}
              className="grid min-h-12 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_auto]"
            >
              <span className={cn("break-all", entry.problem && "py-2")}>
                {entry.name || t("dns.unnamed")}
                {entry.problem && (
                  <span className="text-destructive block text-sm break-normal">
                    {entry.problem}
                  </span>
                )}
              </span>
              <span className="text-muted-foreground break-all max-sm:row-start-2 max-sm:pb-2">
                {entry.node?.name ?? entry.values.join(", ")}
              </span>
              {editable && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t("common.editItem", { name: entry.name })}
                    >
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setEditing(entry)}>
                      <Pencil />
                      {t("common.change")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() =>
                        void save(
                          records.filter((r) => r.name !== entry.name),
                        ).catch(() => undefined)
                      }
                    >
                      <Trash2 />
                      {t("common.remove")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </li>
          ))}
        </ul>
      )}
      <Problem text={file?.error ?? draft.problem("dns.extra_records")} />
      {file && names.some((n) => n.problem) && (
        <Problem text={strict ? t("dns.badNames30") : t("dns.badNames29")} />
      )}
      {strict && !!file?.unknownFields.length && (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
          <p role="alert" className="text-destructive text-sm">
            {t("dns.unknownFields", { fields: file.unknownFields.join(", ") })}
          </p>
          {editable && (
            <Button
              variant="outline"
              size="sm"
              disabled={saveRecords.isPending}
              onClick={() => void save(records).catch(() => undefined)}
            >
              {t("dns.removeFields")}
            </Button>
          )}
        </div>
      )}
      {file && !file.error && !file.writable && (
        <p className="text-muted-foreground text-sm">
          {t("dns.readonlyFile", { path: file.path })}
        </p>
      )}
      {!file && draft.mayEdit("dns") && !moving && (
        <p className="text-muted-foreground text-sm">
          {t.rich("dns.moveToFile", {
            button: (c) => (
              <button
                type="button"
                className="text-foreground rounded underline underline-offset-3"
                disabled={
                  prepare.isPending || draft.isChanged("dns.extra_records")
                }
                onClick={() => prepare.mutate()}
              >
                {c}
              </button>
            ),
          })}
        </p>
      )}
      {moving && (
        <p className="text-muted-foreground text-sm">{t("dns.fileReady")}</p>
      )}
      {editing && (
        <NameDialog
          entry={editing === "new" ? null : editing}
          taken={names.map((n) => n.name)}
          domain={draft.get<string>("dns.base_domain") ?? ""}
          onClose={() => setEditing(null)}
          onSave={(next) =>
            save([
              ...records.filter(
                (r) => editing === "new" || r.name !== editing.name,
              ),
              ...next,
            ])
          }
        />
      )}
    </Section>
  );
}

const ADDRESS = "-";

function NameDialog({
  entry,
  taken,
  domain,
  onClose,
  onSave,
}: {
  entry: OwnName | null;
  taken: string[];
  domain: string;
  onClose: () => void;
  onSave: (records: DnsRecord[]) => void | Promise<void>;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const { nodes } = useNetwork();
  const [text, setText] = useState(entry?.name ?? "");
  const [target, setTarget] = useState(entry?.node?.id ?? ADDRESS);
  const [address, setAddress] = useState(
    entry?.node ? "" : (entry?.values.join(", ") ?? ""),
  );
  const name = fullName(text, domain);
  const node = nodes.find((n) => n.id === target);
  const addresses = node
    ? node.addresses
    : address.split(/[\s,;]+/).filter(Boolean);
  const records = recordsFor(name, addresses);
  const problem =
    name !== entry?.name && taken.includes(name)
      ? t("dns.nameTaken")
      : records.map((r) => checkRecord(r, i18n)).find(Boolean);
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={
        entry ? t("common.changeItem", { name: entry.name }) : t("dns.addName")
      }
      submit={entry ? t("common.change") : t("common.add")}
      disabled={!name || !records.length || !!problem}
      onSubmit={async () => onSave(records)}
    >
      <FormRow
        label={t("common.name")}
        htmlFor="record-name"
        help={
          name && name !== text.trim() ? t("dns.becomes", { name }) : undefined
        }
      >
        <Input
          id="record-name"
          autoFocus
          autoCapitalize="none"
          spellCheck={false}
          placeholder={t("dns.namePlaceholder")}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </FormRow>
      <FormRow label={t("dns.pointsTo")} htmlFor="record-target">
        <Select value={target} onValueChange={setTarget}>
          <SelectTrigger id="record-target" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ADDRESS}>{t("dns.anIp")}</SelectItem>
            {nodes.map((n) => (
              <SelectItem key={n.id} value={n.id}>
                {n.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormRow>
      {!node && (
        <FormRow label={t("dns.ip")} htmlFor="record-address">
          <Input
            id="record-address"
            placeholder="192.168.178.40"
            spellCheck={false}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </FormRow>
      )}
      {problem && text && addresses.length > 0 && (
        <p role="alert" className="text-destructive text-sm">
          {problem}
        </p>
      )}
    </FormDialog>
  );
}

function SplitDns() {
  const { t } = useI18n();
  const draft = useDraft();
  const split =
    draft.get<Record<string, string[]>>("dns.nameservers.split") ?? {};
  const [editing, setEditing] = useState<string | null>(null);
  const without = (domain: string) =>
    Object.fromEntries(Object.entries(split).filter(([d]) => d !== domain));
  const entries = Object.entries(split);
  return (
    <Section
      title={t("dns.split")}
      description={t("dns.splitText")}
      action={
        draft.mayEdit("dns") && (
          <Button variant="outline" onClick={() => setEditing("")}>
            <Plus />
            {t("dns.addDomain")}
          </Button>
        )
      }
    >
      {entries.length > 0 && (
        <ul className="divide-y">
          {entries.map(([domain, servers]) => (
            <li key={domain} className="flex min-h-12 items-center gap-4">
              <span className="min-w-0 flex-1 break-all">
                {domain}{" "}
                <span className="text-muted-foreground">
                  {t("dns.via", {
                    servers: Array.isArray(servers)
                      ? servers.join(", ")
                      : String(servers),
                  })}
                </span>
              </span>
              {draft.mayEdit("dns") && (
                <>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t("common.changeItem", { name: domain })}
                    onClick={() => setEditing(domain)}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={t("common.removeItem", { name: domain })}
                    onClick={() =>
                      draft.set("dns.nameservers.split", without(domain))
                    }
                  >
                    <Trash2 />
                  </Button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <Problem text={draft.problem("dns.nameservers.split")} />
      {editing !== null && (
        <SplitDialog
          domain={editing}
          servers={split[editing] ?? []}
          onClose={() => setEditing(null)}
          onSave={(domain, servers) =>
            draft.set("dns.nameservers.split", {
              ...without(editing),
              [domain]: servers,
            })
          }
        />
      )}
    </Section>
  );
}

function SplitDialog({
  domain,
  servers,
  onClose,
  onSave,
}: {
  domain: string;
  servers: string[];
  onClose: () => void;
  onSave: (domain: string, servers: string[]) => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState(domain);
  const [list, setList] = useState(servers);
  const clean = name.trim().toLowerCase();
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={
        domain ? t("common.changeItem", { name: domain }) : t("dns.addDomain")
      }
      submit={domain ? t("common.change") : t("common.add")}
      disabled={!/^[a-z0-9_-]+(\.[a-z0-9_-]+)*$/.test(clean) || !list.length}
      onSubmit={async () => onSave(clean, list)}
    >
      <FormRow
        label={t("dns.domainLabel")}
        htmlFor="split-domain"
        help={t("dns.domainHelp")}
      >
        <Input
          id="split-domain"
          autoFocus
          autoCapitalize="none"
          spellCheck={false}
          placeholder={t("dns.companyPlaceholder")}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </FormRow>
      <FormRow label={t("dns.splitServers")}>
        <ListInput
          sortable
          label={t("dns.servers")}
          item="ip-or-url"
          placeholder="10.20.0.53"
          value={list}
          onChange={setList}
        />
      </FormRow>
    </FormDialog>
  );
}

function SearchDomains() {
  const { t } = useI18n();
  const draft = useDraft();
  return (
    <Section
      title={t("dns.searchDomains")}
      description={t("dns.searchDomainsText")}
    >
      <ListInput
        sortable
        label={t("dns.searchDomain")}
        item="domain"
        placeholder={t("dns.companyPlaceholder")}
        value={draft.get<string[]>("dns.search_domains") ?? []}
        disabled={!draft.mayEdit("dns")}
        onChange={(next) => draft.set("dns.search_domains", next)}
      />
      <Problem text={draft.problem("dns.search_domains")} />
    </Section>
  );
}
