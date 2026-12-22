"use client";

import {
  Check,
  ChevronDown,
  Laptop,
  Loader2,
  Server,
  Smartphone,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "~/components/ui/collapsible";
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
import type { HsNode } from "~/lib/headscale-types";
import { isCidr, isExitRoute } from "~/lib/ip";
import { offersExit, personName } from "~/lib/nodes";
import { joinCommand, type JoinOptions } from "~/lib/join";
import { api } from "~/trpc/react";
import { ChoiceCards } from "../app/choice";
import { CodeLine } from "../app/copy-button";
import { FormRow } from "../app/form-dialog";
import { Notice } from "../app/page";
import { TagPicker } from "../policy/tag-picker";
import { useTags } from "../policy/use-policy";

type Kind = "phone" | "computer" | "server";
const NOBODY = "-";

const EMPTY: JoinOptions = {
  os: "linux",
  hostname: "",
  exitNode: false,
  routes: [],
  ssh: false,
  acceptRoutes: false,
};

export function AddDevice({
  existing,
  onClose,
  onShow,
}: {
  existing: HsNode[];
  onClose: () => void;
  onShow: (id: string) => void;
}) {
  const [kind, setKind] = useState<Kind>("computer");
  const [step, setStep] = useState<"form" | "command" | "manual">("form");
  const [owner, setOwner] = useState<string>();
  const [newPerson, setNewPerson] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [options, setOptions] = useState(EMPTY);
  const [routesText, setRoutesText] = useState("");
  const [ephemeral, setEphemeral] = useState(false);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);

  const utils = api.useUtils();
  const status = api.status.get.useQuery().data;
  const users = api.users.list.useQuery().data;
  const { ensure } = useTags();
  const createUser = api.users.create.useMutation();
  const createKey = api.keys.createJoin.useMutation();
  const url = status?.publicUrl ?? "";

  const nobody = owner === NOBODY || (owner === undefined && kind === "server");
  const person = nobody ? undefined : (owner ?? users?.[0]?.id);
  const needsPerson = !nobody && users?.length === 0;
  const routes = routesText.split(/[\s,;]+/).filter(Boolean);
  const badRoute = routes.find((r) => !isCidr(r));
  const ready =
    (nobody
      ? tags.length > 0
      : person !== undefined || newPerson.trim() !== "") && !badRoute;

  /** Legt die Person an, falls es noch keine gibt. */
  const ensurePerson = async () => {
    if (person) return person;
    await createUser.mutateAsync({ name: newPerson.trim() });
    const list = await utils.users.list.fetch(undefined, { staleTime: 0 });
    await utils.users.list.invalidate();
    return list.find((u) => u.name === newPerson.trim())?.id;
  };

  const next = async () => {
    setBusy(true);
    try {
      if (kind === "phone") {
        const id = await ensurePerson();
        setOwner(id);
        setStep("manual");
        return;
      }
      if (nobody) await ensure(tags);
      const { key: created } = await createKey.mutateAsync({
        userId: nobody ? undefined : await ensurePerson(),
        tags: nobody ? tags : [],
        reusable: false,
        ephemeral,
        expiry: new Date(Date.now() + 3600_000).toISOString(),
      });
      setKey(created);
      setStep("command");
    } catch {
      // Die Meldung zeigt schon die zentrale Fehlerbehandlung.
    } finally {
      setBusy(false);
    }
  };

  const set = (patch: Partial<JoinOptions>) =>
    setOptions({ ...options, ...patch });
  const wanted = {
    ...options,
    routes,
    os: kind === "server" ? ("linux" as const) : options.os,
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Gerät hinzufügen</DialogTitle>
          <DialogDescription>
            {step === "form"
              ? "Was für ein Gerät ist es, und wem gehört es?"
              : step === "command"
                ? "Führe das auf dem neuen Gerät aus. Der Befehl gilt eine Stunde und nur einmal."
                : "Verbinde das Gerät über die Tailscale-App."}
          </DialogDescription>
        </DialogHeader>

        {step === "form" && (
          <div className="space-y-5">
            <ChoiceCards<Kind>
              label="Art des Geräts"
              value={kind}
              onChange={setKind}
              className="grid-cols-3 sm:grid-cols-3"
              choices={[
                { value: "computer", title: "Computer", icon: <Laptop /> },
                { value: "phone", title: "Telefon", icon: <Smartphone /> },
                { value: "server", title: "Server", icon: <Server /> },
              ]}
            />

            {needsPerson ? (
              <FormRow
                label="Wem gehört es?"
                htmlFor="new-person"
                help="Es gibt noch keine Personen. Diese wird gleich angelegt."
              >
                <Input
                  id="new-person"
                  placeholder="Benutzername, zum Beispiel mira"
                  autoCapitalize="none"
                  value={newPerson}
                  onChange={(e) => setNewPerson(e.target.value)}
                />
              </FormRow>
            ) : (
              <FormRow label="Wem gehört es?" htmlFor="owner">
                <Select
                  value={nobody ? NOBODY : (person ?? "")}
                  onValueChange={setOwner}
                >
                  <SelectTrigger id="owner" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {users?.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {personName(u)}
                      </SelectItem>
                    ))}
                    {kind !== "phone" && (
                      <SelectItem value={NOBODY}>
                        Niemandem, es bekommt einen Tag
                      </SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </FormRow>
            )}
            {nobody && (
              <FormRow label="Tag">
                <TagPicker value={tags} onChange={setTags} />
              </FormRow>
            )}

            {kind !== "phone" && (
              <Collapsible>
                <CollapsibleTrigger className="group flex items-center gap-1.5 rounded-md font-medium">
                  Weitere Möglichkeiten
                  <ChevronDown className="text-muted-foreground size-4 transition-transform group-data-open:rotate-180" />
                </CollapsibleTrigger>
                <CollapsibleContent className="space-y-4 pt-3">
                  <FormRow
                    label="Name"
                    htmlFor="hostname"
                    help="Leer übernimmt den Namen, den das Gerät schon hat."
                  >
                    <Input
                      id="hostname"
                      autoCapitalize="none"
                      value={options.hostname}
                      onChange={(e) =>
                        set({
                          hostname: e.target.value
                            .toLowerCase()
                            .replace(/[^a-z0-9-]/g, ""),
                        })
                      }
                    />
                  </FormRow>
                  <FormRow
                    label="Netz freigeben"
                    htmlFor="routes"
                    help={
                      badRoute
                        ? `${badRoute} ist kein Adressbereich.`
                        : "Andere Geräte erreichen dann über dieses Gerät zum Beispiel dein Heimnetz."
                    }
                  >
                    <Input
                      id="routes"
                      placeholder="192.168.178.0/24"
                      aria-invalid={badRoute !== undefined}
                      value={routesText}
                      onChange={(e) => setRoutesText(e.target.value)}
                    />
                  </FormRow>
                  <Tick
                    label="Als Exit-Node anbieten"
                    help="Andere Geräte können darüber ins Internet gehen."
                    checked={options.exitNode}
                    onChange={(exitNode) => set({ exitNode })}
                  />
                  <Tick
                    label="Freigegebene Netze anderer Geräte nutzen"
                    checked={options.acceptRoutes}
                    onChange={(acceptRoutes) => set({ acceptRoutes })}
                  />
                  <Tick
                    label="SSH über das Netz erlauben"
                    help="Nur Linux und macOS. Wer sich anmelden darf, regelst du unter Zugriff."
                    checked={options.ssh}
                    onChange={(ssh) => set({ ssh })}
                  />
                  <Tick
                    label="Kurzlebig"
                    help="Verschwindet von selbst, wenn es offline geht. Gut für Container und CI."
                    checked={ephemeral}
                    onChange={setEphemeral}
                  />
                </CollapsibleContent>
              </Collapsible>
            )}
            <DialogFooter>
              {kind !== "phone" && (
                <Button
                  type="button"
                  variant="ghost"
                  className="sm:mr-auto"
                  onClick={() => setStep("manual")}
                >
                  Gerät wartet schon
                </Button>
              )}
              <Button disabled={!ready || busy} onClick={next}>
                {busy && <Loader2 className="animate-spin" />}
                Weiter
              </Button>
            </DialogFooter>
          </div>
        )}

        {step === "command" && (
          <CommandStep
            options={wanted}
            url={url}
            authKey={key}
            onOs={(os) => set({ os })}
            showOs={kind === "computer"}
          />
        )}
        {step === "command" && (
          <Waiting
            existing={existing}
            options={wanted}
            onClose={onClose}
            onShow={onShow}
          />
        )}
        {step === "manual" && (
          <Manual
            phone={kind === "phone"}
            url={url}
            existing={existing}
            person={person}
            onPerson={setOwner}
            onClose={onClose}
            onShow={onShow}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function Tick({
  label,
  help,
  checked,
  onChange,
}: {
  label: string;
  help?: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className="flex items-start gap-3">
      <Checkbox
        className="mt-1"
        checked={checked}
        onCheckedChange={(on) => onChange(on === true)}
      />
      <span>
        <span className="font-medium">{label}</span>
        {help && (
          <span className="text-muted-foreground block text-sm">{help}</span>
        )}
      </span>
    </label>
  );
}

function CommandStep({
  options,
  url,
  authKey,
  onOs,
  showOs,
}: {
  options: JoinOptions;
  url: string;
  authKey: string;
  onOs: (os: JoinOptions["os"]) => void;
  showOs: boolean;
}) {
  const forwarding =
    options.os === "linux" && (options.exitNode || options.routes.length > 0);
  return (
    <div className="space-y-5">
      {showOs && (
        <ChoiceCards
          label="Betriebssystem"
          value={options.os}
          onChange={onOs}
          className="grid-cols-3 sm:grid-cols-3"
          choices={[
            { value: "linux", title: "Linux" },
            { value: "macos", title: "macOS" },
            { value: "windows", title: "Windows" },
          ]}
        />
      )}
      <ol className="space-y-4">
        <li className="space-y-2">
          <p className="font-medium">1. Tailscale installieren</p>
          {options.os === "linux" ? (
            <CodeLine
              label="Installationsbefehl kopieren"
              text="curl -fsSL https://tailscale.com/install.sh | sh"
            />
          ) : (
            <p className="text-muted-foreground">
              Lade es von{" "}
              <a
                className="text-foreground underline underline-offset-3"
                href="https://tailscale.com/download"
                target="_blank"
                rel="noreferrer"
              >
                tailscale.com/download
              </a>{" "}
              und öffne danach{" "}
              {options.os === "windows"
                ? "die PowerShell als Administrator"
                : "das Terminal"}
              .
            </p>
          )}
        </li>
        {forwarding && (
          <li className="space-y-2">
            <p className="font-medium">2. Weiterleitung einschalten</p>
            <CodeLine
              label="Befehl zur Weiterleitung kopieren"
              text={
                "printf 'net.ipv4.ip_forward = 1\\nnet.ipv6.conf.all.forwarding = 1\\n' | sudo tee /etc/sysctl.d/99-tailscale.conf && sudo sysctl -p /etc/sysctl.d/99-tailscale.conf"
              }
            />
          </li>
        )}
        <li className="space-y-2">
          <p className="font-medium">{forwarding ? 3 : 2}. Verbinden</p>
          <CodeLine
            label="Verbindungsbefehl kopieren"
            text={joinCommand(options, url, authKey)}
          />
        </li>
      </ol>
    </div>
  );
}

/** Wartet auf das neue Gerät und gibt frei, was dafür gewünscht war. */
function useArrival(existing: HsNode[], options: JoinOptions | null) {
  const known = useRef(new Set(existing.map((n) => n.id)));
  const utils = api.useUtils();
  const nodes = api.nodes.list.useQuery(undefined, {
    refetchInterval: 2000,
  }).data;
  const node = nodes?.find((n) => !known.current.has(n.id));
  const approve = api.nodes.approve.useMutation();
  const setRoutes = api.nodes.setRoutes.useMutation();
  const done = useRef({ approved: false, routes: false });

  const wanted = useMemo(
    () =>
      options
        ? [
            ...options.routes,
            ...(options.exitNode ? ["0.0.0.0/0", "::/0"] : []),
          ]
        : [],
    [options],
  );
  useEffect(() => {
    if (!node || !options) return;
    const target = { id: node.id, name: node.name };
    if (!node.approved && !done.current.approved) {
      done.current.approved = true;
      approve.mutate(
        { node: target },
        { onSuccess: () => utils.nodes.list.invalidate() },
      );
    }
    // Die Routen meldet das Gerät erst kurz nach dem Beitritt.
    const offered =
      wanted.length > 0 &&
      wanted.every((r) =>
        isExitRoute(r) ? offersExit(node) : node.advertisedRoutes.includes(r),
      );
    if (offered && !done.current.routes) {
      done.current.routes = true;
      setRoutes.mutate(
        {
          node: target,
          routes: [...new Set([...node.enabledRoutes, ...wanted])],
        },
        { onSuccess: () => utils.nodes.list.invalidate() },
      );
    }
  }, [node, options, wanted, approve, setRoutes, utils]);
  return node;
}

function Waiting({
  existing,
  options,
  onClose,
  onShow,
}: {
  existing: HsNode[];
  options: JoinOptions;
  onClose: () => void;
  onShow: (id: string) => void;
}) {
  const node = useArrival(existing, options);
  return node ? (
    <Arrived node={node} onClose={onClose} onShow={onShow} />
  ) : (
    <p
      role="status"
      className="text-muted-foreground flex items-center gap-2.5 border-t pt-4"
    >
      <Loader2 className="size-4 animate-spin" />
      Warte auf das Gerät. Es erscheint hier von selbst.
    </p>
  );
}

function Arrived({
  node,
  onClose,
  onShow,
}: {
  node: HsNode;
  onClose: () => void;
  onShow: (id: string) => void;
}) {
  return (
    <div role="status" className="space-y-4 border-t pt-4">
      <p className="flex items-center gap-2.5 font-medium">
        <span className="bg-success text-background grid size-6 place-items-center rounded-full">
          <Check className="size-4" />
        </span>
        {node.name} ist im Netz.
      </p>
      <DialogFooter>
        <Button variant="outline" onClick={() => onShow(node.id)}>
          Gerät ansehen
        </Button>
        <Button onClick={onClose}>Fertig</Button>
      </DialogFooter>
    </div>
  );
}

function Manual({
  phone,
  url,
  existing,
  person,
  onPerson,
  onClose,
  onShow,
}: {
  phone: boolean;
  url: string;
  existing: HsNode[];
  person: string | undefined;
  onPerson: (id: string) => void;
  onClose: () => void;
  onShow: (id: string) => void;
}) {
  const [request, setRequest] = useState("");
  const users = api.users.list.useQuery().data;
  const utils = api.useUtils();
  const register = api.nodes.register.useMutation({
    meta: { quiet: true },
    onSuccess: () => utils.nodes.list.invalidate(),
  });
  // Mit Identity Provider ist das Gerät schon da, ohne dass hier etwas steht.
  const node = useArrival(existing, null);
  if (node) return <Arrived node={node} onClose={onClose} onShow={onShow} />;

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (person) register.mutate({ request, userId: person });
      }}
    >
      {phone && (
        <ol className="space-y-4">
          <li>
            <p className="font-medium">
              1. Tailscale aus dem App Store oder Play Store laden
            </p>
          </li>
          <li className="space-y-2">
            <p className="font-medium">2. Eigenen Server eintragen</p>
            <p className="text-muted-foreground text-sm">
              Tippe oben rechts auf das Konto-Symbol. Auf dem iPhone geht es
              weiter mit „Log in“ und im Menü oben rechts „Use custom
              coordination server“. Unter Android öffnest du „Accounts“ und im
              Menü „Use an alternate server“.
            </p>
            <CodeLine text={url} label="Adresse kopieren" />
          </li>
          <li>
            <p className="font-medium">3. Anmelden</p>
            <p className="text-muted-foreground text-sm">
              Danach öffnet sich eine Seite mit einem Befehl. Kopiere ihn
              hierher.
            </p>
          </li>
        </ol>
      )}
      {register.error && <Notice tone="error">{register.error.message}</Notice>}
      <FormRow
        label={
          phone
            ? "Befehl von der Seite"
            : "Link oder Befehl, den das Gerät anzeigt"
        }
        htmlFor="request"
        help={
          phone
            ? "Meldest du dich über einen Identity Provider an, bleibt das leer. Das Gerät erscheint dann von selbst."
            : undefined
        }
      >
        <Input
          id="request"
          autoComplete="off"
          spellCheck={false}
          placeholder={`${url}/register/…`}
          value={request}
          onChange={(e) => setRequest(e.target.value)}
        />
      </FormRow>
      {!phone && (
        <FormRow label="Wem gehört es?" htmlFor="manual-owner">
          <Select value={person ?? ""} onValueChange={onPerson}>
            <SelectTrigger id="manual-owner" className="w-full">
              <SelectValue placeholder="Person auswählen" />
            </SelectTrigger>
            <SelectContent>
              {users?.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {personName(u)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormRow>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Schließen
        </Button>
        <Button disabled={!request.trim() || !person || register.isPending}>
          {register.isPending && <Loader2 className="animate-spin" />}
          Hinzufügen
        </Button>
      </DialogFooter>
    </form>
  );
}
