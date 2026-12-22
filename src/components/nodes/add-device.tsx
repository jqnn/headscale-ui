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

import { useI18n } from "~/i18n";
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
import type { HsNode, HsUser } from "~/lib/headscale-types";
import { isCidr, isExitRoute } from "~/lib/ip";
import { offersExit, personName } from "~/lib/nodes";
import { joinCommand, type JoinOptions } from "~/lib/join";
import { api } from "~/trpc/react";
import { ChoiceCards } from "../app/choice";
import { CodeLine } from "../app/copy-button";
import { FormRow } from "../app/form-dialog";
import { Notice } from "../app/page";
import { useCan } from "../app/viewer";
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
  self,
  existing,
  onClose,
  onShow,
}: {
  /** Only for the own person: then there is no owner to choose. */
  self?: HsUser;
  existing: HsNode[];
  onClose: () => void;
  onShow: (id: string) => void;
}) {
  const { t } = useI18n();
  const can = useCan();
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

  const nobody =
    !self && (owner === NOBODY || (owner === undefined && kind === "server"));
  const person = nobody ? undefined : (self?.id ?? owner ?? users?.[0]?.id);
  const needsPerson = !nobody && users?.length === 0;
  const routes = routesText.split(/[\s,;]+/).filter(Boolean);
  const badRoute = routes.find((r) => !isCidr(r));
  const ready =
    (nobody
      ? tags.length > 0
      : person !== undefined || newPerson.trim() !== "") && !badRoute;

  /** Creates the person if there is none yet. */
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
      // The central error handling already shows the message.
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
          <DialogTitle>{t("devices.add")}</DialogTitle>
          <DialogDescription>
            {step === "form"
              ? t(self ? "addDevice.stepWhatSelf" : "addDevice.stepWhat")
              : step === "command"
                ? t("addDevice.stepCommand")
                : t("addDevice.stepApp")}
          </DialogDescription>
        </DialogHeader>

        {step === "form" && (
          <div className="space-y-5">
            <ChoiceCards<Kind>
              label={t("addDevice.kind")}
              value={kind}
              onChange={setKind}
              className="grid-cols-3 sm:grid-cols-3"
              choices={[
                {
                  value: "computer",
                  title: t("addDevice.computer"),
                  icon: <Laptop />,
                },
                {
                  value: "phone",
                  title: t("addDevice.phone"),
                  icon: <Smartphone />,
                },
                {
                  value: "server",
                  title: t("addDevice.server"),
                  icon: <Server />,
                },
              ]}
            />

            {self ? null : needsPerson ? (
              <FormRow
                label={t("addDevice.owner")}
                htmlFor="new-person"
                help={t("addDevice.firstPerson")}
              >
                <Input
                  id="new-person"
                  placeholder={t("addDevice.firstPersonPlaceholder")}
                  autoCapitalize="none"
                  value={newPerson}
                  onChange={(e) => setNewPerson(e.target.value)}
                />
              </FormRow>
            ) : (
              <FormRow label={t("addDevice.owner")} htmlFor="owner">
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
                        {t("addDevice.nobody")}
                      </SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </FormRow>
            )}
            {nobody && (
              <FormRow label={t("common.tag")}>
                <TagPicker value={tags} onChange={setTags} />
              </FormRow>
            )}

            {kind !== "phone" && (
              <Collapsible>
                <CollapsibleTrigger className="group flex items-center gap-1.5 rounded-md font-medium">
                  {t("addDevice.more")}
                  <ChevronDown className="text-muted-foreground size-4 transition-transform group-data-open:rotate-180" />
                </CollapsibleTrigger>
                <CollapsibleContent className="space-y-4 pt-3">
                  <FormRow
                    label={t("common.name")}
                    htmlFor="hostname"
                    help={t("addDevice.nameHelp")}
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
                  {can("routes") && (
                    <>
                      <FormRow
                        label={t("addDevice.share")}
                        htmlFor="routes"
                        help={
                          badRoute
                            ? t("errors.notCidr", { value: badRoute })
                            : t("addDevice.shareHelp")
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
                        label={t("addDevice.exitNode")}
                        help={t("addDevice.exitNodeHelp")}
                        checked={options.exitNode}
                        onChange={(exitNode) => set({ exitNode })}
                      />
                    </>
                  )}
                  <Tick
                    label={t("addDevice.acceptRoutes")}
                    checked={options.acceptRoutes}
                    onChange={(acceptRoutes) => set({ acceptRoutes })}
                  />
                  <Tick
                    label={t("addDevice.ssh")}
                    help={t("addDevice.sshHelp")}
                    checked={options.ssh}
                    onChange={(ssh) => set({ ssh })}
                  />
                  <Tick
                    label={t("addDevice.ephemeral")}
                    help={t("addDevice.ephemeralHelp")}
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
                  {t("addDevice.waiting")}
                </Button>
              )}
              <Button disabled={!ready || busy} onClick={next}>
                {busy && <Loader2 className="animate-spin" />}
                {t("addDevice.next")}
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
            onPerson={self ? null : setOwner}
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
  const { t } = useI18n();
  const forwarding =
    options.os === "linux" && (options.exitNode || options.routes.length > 0);
  return (
    <div className="space-y-5">
      {showOs && (
        <ChoiceCards
          label={t("addDevice.os")}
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
          <p className="font-medium">{t("addDevice.install")}</p>
          {options.os === "linux" ? (
            <CodeLine
              label={t("addDevice.copyInstall")}
              text="curl -fsSL https://tailscale.com/install.sh | sh"
            />
          ) : (
            <p className="text-muted-foreground">
              {t.rich("addDevice.download", {
                os: options.os,
                link: (c) => (
                  <a
                    className="text-foreground underline underline-offset-3"
                    href="https://tailscale.com/download"
                    target="_blank"
                    rel="noreferrer"
                  >
                    {c}
                  </a>
                ),
              })}
            </p>
          )}
        </li>
        {forwarding && (
          <li className="space-y-2">
            <p className="font-medium">{t("addDevice.forwarding")}</p>
            <CodeLine
              label={t("addDevice.copyForwarding")}
              text={
                "printf 'net.ipv4.ip_forward = 1\\nnet.ipv6.conf.all.forwarding = 1\\n' | sudo tee /etc/sysctl.d/99-tailscale.conf && sudo sysctl -p /etc/sysctl.d/99-tailscale.conf"
              }
            />
          </li>
        )}
        <li className="space-y-2">
          <p className="font-medium">
            {t("addDevice.connect", { step: forwarding ? 3 : 2 })}
          </p>
          <CodeLine
            label={t("addDevice.copyConnect")}
            text={joinCommand(options, url, authKey)}
          />
        </li>
      </ol>
    </div>
  );
}

/** Waits for the new device and approves what was requested for it. */
function useArrival(existing: HsNode[], options: JoinOptions | null) {
  const [known] = useState(() => new Set(existing.map((n) => n.id)));
  const utils = api.useUtils();
  const can = useCan();
  const mayApprove = can("devices");
  const nodes = api.nodes.list.useQuery(undefined, {
    refetchInterval: 2000,
  }).data;
  const node = nodes?.find((n) => !known.has(n.id));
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
    if (mayApprove && !node.approved && !done.current.approved) {
      done.current.approved = true;
      approve.mutate(
        { node: target },
        { onSuccess: () => utils.nodes.list.invalidate() },
      );
    }
    // The device reports its routes only shortly after joining.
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
  }, [node, options, wanted, mayApprove, approve, setRoutes, utils]);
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
  const { t } = useI18n();
  const node = useArrival(existing, options);
  return node ? (
    <Arrived node={node} onClose={onClose} onShow={onShow} />
  ) : (
    <p
      role="status"
      className="text-muted-foreground flex items-center gap-2.5 border-t pt-4"
    >
      <Loader2 className="size-4 animate-spin" />
      {t("addDevice.waitingFor")}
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
  const { t } = useI18n();
  return (
    <div role="status" className="space-y-4 border-t pt-4">
      <p className="flex items-center gap-2.5 font-medium">
        <span className="bg-success text-background grid size-6 place-items-center rounded-full">
          <Check className="size-4" />
        </span>
        {t("addDevice.arrived", { name: node.name })}
      </p>
      {!node.approved && <p>{t("device.pendingText")}</p>}
      <DialogFooter>
        <Button variant="outline" onClick={() => onShow(node.id)}>
          {t("addDevice.showDevice")}
        </Button>
        <Button onClick={onClose}>{t("common.done")}</Button>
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
  onPerson: ((id: string) => void) | null;
  onClose: () => void;
  onShow: (id: string) => void;
}) {
  const { t } = useI18n();
  const [request, setRequest] = useState("");
  const users = api.users.list.useQuery().data;
  const utils = api.useUtils();
  const register = api.nodes.register.useMutation({
    meta: { quiet: true },
    onSuccess: () => utils.nodes.list.invalidate(),
  });
  // With an identity provider the device is already there without anything
  // showing up here.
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
            <p className="font-medium">{t("addDevice.appInstall")}</p>
          </li>
          <li className="space-y-2">
            <p className="font-medium">{t("addDevice.appServer")}</p>
            <p className="text-muted-foreground text-sm">
              {t("addDevice.appServerText")}
            </p>
            <CodeLine text={url} label={t("common.copyAddress")} />
          </li>
          <li>
            <p className="font-medium">{t("addDevice.appSignIn")}</p>
            <p className="text-muted-foreground text-sm">
              {t("addDevice.appSignInText")}
            </p>
          </li>
        </ol>
      )}
      {register.error && <Notice tone="error">{register.error.message}</Notice>}
      <FormRow
        label={phone ? t("addDevice.appCommand") : t("addDevice.request")}
        htmlFor="request"
        help={phone ? t("addDevice.appSsoHelp") : undefined}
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
      {!phone && onPerson && (
        <FormRow label={t("addDevice.owner")} htmlFor="manual-owner">
          <Select value={person ?? ""} onValueChange={onPerson}>
            <SelectTrigger id="manual-owner" className="w-full">
              <SelectValue placeholder={t("addDevice.choosePerson")} />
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
          {t("common.close")}
        </Button>
        <Button disabled={!request.trim() || !person || register.isPending}>
          {register.isPending && <Loader2 className="animate-spin" />}
          {t("common.add")}
        </Button>
      </DialogFooter>
    </form>
  );
}
