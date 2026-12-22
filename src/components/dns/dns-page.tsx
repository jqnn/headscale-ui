"use client";

import { MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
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
import { useDraft } from "../config/draft";
import { ConfigGate } from "../config/gate";
import { ListInput } from "../config/list-input";
import { OptionGroups } from "../config/option-field";
import { useNetwork } from "../policy/use-policy";

export function DnsPage() {
  return (
    <Page>
      <PageHeader
        title="Namen & DNS"
        description="Wie deine Geräte sich gegenseitig und das Internet finden."
      />
      <ConfigGate>
        <MagicDns />
        <Resolvers />
        <OwnNames />
        <SplitDns />
        <SearchDomains />
        <OptionGroups section="dns" only={["Zertifikate"]} />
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
  const draft = useDraft();
  const { nodes } = useNetwork();
  const on = draft.get<boolean>("dns.magic_dns");
  const domain = draft.get<string>("dns.base_domain") ?? "";
  const example = nodes[0];
  return (
    <Section
      title={<label htmlFor="magic">Geräte über ihren Namen erreichen</label>}
      description={
        example && domain
          ? `Statt ${example.addresses[0]} tippst du ${example.name}.${domain}.`
          : "Statt einer Adresse tippst du den Namen des Geräts."
      }
      action={
        <Switch
          id="magic"
          checked={on}
          disabled={!draft.editable}
          onCheckedChange={(next) => draft.set("dns.magic_dns", next)}
        />
      }
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label htmlFor="domain">Alle Namen enden auf</label>
        <Input
          id="domain"
          className="w-64"
          placeholder="heim.internal"
          autoCapitalize="none"
          spellCheck={false}
          disabled={!draft.editable}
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
  const draft = useDraft();
  const servers = draft.get<string[]>("dns.nameservers.global") ?? [];
  const provider = providerOf(servers);
  const [own, setOwn] = useState(false);
  const choice = own ? "own" : (provider?.id ?? "own");
  return (
    <Section title="Internetadressen auflösen mit">
      <ChoiceCards
        label="Internetadressen auflösen mit"
        value={choice}
        disabled={!draft.editable}
        onChange={(next) => {
          const preset = PROVIDERS.find((p) => p.id === next);
          setOwn(!preset);
          if (preset) draft.set("dns.nameservers.global", [...preset.servers]);
        }}
        choices={[
          ...PROVIDERS.map((p) => ({
            value: p.id,
            title: p.title,
            text: p.text,
          })),
          {
            value: "own",
            title: "Eigene Server",
            text: "Zum Beispiel Pi-hole",
          },
        ]}
      />
      {choice === "own" && (
        <div className="mt-4">
          <ListInput
            label="DNS-Server"
            item="ip-or-url"
            placeholder="192.168.178.2"
            value={servers}
            disabled={!draft.editable}
            onChange={(next) => draft.set("dns.nameservers.global", next)}
          />
        </div>
      )}
      <Problem text={draft.problem("dns.nameservers.global")} />
      <div className="mt-5 flex items-start justify-between gap-6">
        <label htmlFor="override">
          Auch dann verwenden, wenn ein Gerät eigene DNS-Server eingestellt hat
        </label>
        <Switch
          id="override"
          checked={draft.get<boolean>("dns.override_local_dns")}
          disabled={!draft.editable}
          onCheckedChange={(next) => draft.set("dns.override_local_dns", next)}
        />
      </div>
      <Problem text={draft.problem("dns.override_local_dns")} />
    </Section>
  );
}

function OwnNames() {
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
  // Die Umstellung auf eine Datei ist vorgemerkt, aber noch nicht übernommen.
  const moving = draft.isChanged("dns.extra_records_path");
  const file = store?.store === "file" ? store : null;
  const config = draft.get<unknown>("dns.extra_records");
  const records = file
    ? file.records
    : Array.isArray(config)
      ? (config as DnsRecord[])
      : [];
  const names = ownNames(records, nodes);
  const strict = draft.state?.generation === "0.30";
  const editable =
    draft.isAdmin && !moving && (file ? file.writable : draft.editable);

  const save = async (next: DnsRecord[]) => {
    if (!file) return draft.set("dns.extra_records", next);
    await saveRecords.mutateAsync({ records: next });
    toast.success(
      "Gespeichert. Deine Geräte kennen den Namen in wenigen Sekunden.",
    );
  };

  return (
    <Section
      title="Eigene Namen"
      description="Für alles, was selbst nicht im Netz angemeldet ist, oder als zweiter Name für ein Gerät."
      action={
        editable && (
          <Button variant="outline" onClick={() => setEditing("new")}>
            <Plus />
            Name hinzufügen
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
                {entry.name || "Ohne Namen"}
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
                      aria-label={`${entry.name} bearbeiten`}
                    >
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onSelect={() => setEditing(entry)}>
                      <Pencil />
                      Ändern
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
                      Entfernen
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
        <Problem
          text={
            strict
              ? "Mit den rot markierten Namen startet Headscale nicht. Ändere oder entferne sie."
              : "Die rot markierten Namen kommen bei deinen Geräten nicht an. Ab Version 0.30 startet Headscale damit nicht mehr."
          }
        />
      )}
      {strict && !!file?.unknownFields.length && (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
          <p role="alert" className="text-destructive text-sm">
            In der Datei stehen Angaben, mit denen Headscale nicht startet:{" "}
            {file.unknownFields.join(", ")}.
          </p>
          {editable && (
            <Button
              variant="outline"
              size="sm"
              disabled={saveRecords.isPending}
              onClick={() => void save(records).catch(() => undefined)}
            >
              Angaben entfernen
            </Button>
          )}
        </div>
      )}
      {file && !file.error && !file.writable && (
        <p className="text-muted-foreground text-sm">
          Die Namen stehen in {file.path}. Die Datei ist für diese Oberfläche
          schreibgeschützt.
        </p>
      )}
      {!file && draft.editable && !moving && (
        <p className="text-muted-foreground text-sm">
          Jede Änderung hier braucht einen Neustart von Headscale.{" "}
          <button
            type="button"
            className="text-foreground rounded underline underline-offset-3"
            disabled={prepare.isPending || draft.isChanged("dns.extra_records")}
            onClick={() => prepare.mutate()}
          >
            Namen in eine eigene Datei legen
          </button>
          , dann gelten sie sofort.
        </p>
      )}
      {moving && (
        <p className="text-muted-foreground text-sm">
          Übernimm die Änderung unten, danach gelten neue Namen sofort.
        </p>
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
      ? "Diesen Namen gibt es schon."
      : records.map(checkRecord).find(Boolean);
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={entry ? `${entry.name} ändern` : "Name hinzufügen"}
      submit={entry ? "Ändern" : "Hinzufügen"}
      disabled={!name || !records.length || !!problem}
      onSubmit={async () => onSave(records)}
    >
      <FormRow
        label="Name"
        htmlFor="record-name"
        help={name && name !== text.trim() ? `Wird zu ${name}.` : undefined}
      >
        <Input
          id="record-name"
          autoFocus
          autoCapitalize="none"
          spellCheck={false}
          placeholder="drucker"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </FormRow>
      <FormRow label="Zeigt auf" htmlFor="record-target">
        <Select value={target} onValueChange={setTarget}>
          <SelectTrigger id="record-target" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ADDRESS}>Eine IP-Adresse</SelectItem>
            {nodes.map((n) => (
              <SelectItem key={n.id} value={n.id}>
                {n.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormRow>
      {!node && (
        <FormRow label="IP-Adresse" htmlFor="record-address">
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
  const draft = useDraft();
  const split =
    draft.get<Record<string, string[]>>("dns.nameservers.split") ?? {};
  const [editing, setEditing] = useState<string | null>(null);
  const without = (domain: string) =>
    Object.fromEntries(Object.entries(split).filter(([d]) => d !== domain));
  const entries = Object.entries(split);
  return (
    <Section
      title="Einzelne Domains woanders nachfragen"
      description="Zum Beispiel, damit Namen aus deiner Firma vom DNS-Server der Firma kommen."
      action={
        draft.editable && (
          <Button variant="outline" onClick={() => setEditing("")}>
            <Plus />
            Domain hinzufügen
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
                  über{" "}
                  {Array.isArray(servers)
                    ? servers.join(", ")
                    : String(servers)}
                </span>
              </span>
              {draft.editable && (
                <>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`${domain} ändern`}
                    onClick={() => setEditing(domain)}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`${domain} entfernen`}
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
  const [name, setName] = useState(domain);
  const [list, setList] = useState(servers);
  const clean = name.trim().toLowerCase();
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={domain ? `${domain} ändern` : "Domain hinzufügen"}
      submit={domain ? "Ändern" : "Hinzufügen"}
      disabled={!/^[a-z0-9_-]+(\.[a-z0-9_-]+)*$/.test(clean) || !list.length}
      onSubmit={async () => onSave(clean, list)}
    >
      <FormRow
        label="Domain"
        htmlFor="split-domain"
        help="Gilt auch für alle Namen darunter."
      >
        <Input
          id="split-domain"
          autoFocus
          autoCapitalize="none"
          spellCheck={false}
          placeholder="firma.example"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </FormRow>
      <FormRow label="DNS-Server dafür">
        <ListInput
          label="DNS-Server"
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
  const draft = useDraft();
  return (
    <Section
      title="Kurze Namen ergänzen"
      description="Tippst du nur einen Namen ohne Punkt, probieren deine Geräte auch diese Endungen."
    >
      <ListInput
        label="Suchdomain"
        item="domain"
        placeholder="firma.example"
        value={draft.get<string[]>("dns.search_domains") ?? []}
        disabled={!draft.editable}
        onChange={(next) => draft.set("dns.search_domains", next)}
      />
      <Problem text={draft.problem("dns.search_domains")} />
    </Section>
  );
}
