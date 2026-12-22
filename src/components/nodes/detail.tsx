"use client";

import { X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "~/components/ui/popover";
import { Switch } from "~/components/ui/switch";
import { ago, date, inDays, listing, monthYear } from "~/lib/format";
import type { HsNode } from "~/lib/headscale-types";
import { isExitRoute } from "~/lib/ip";
import {
  isExitNode,
  offersExit,
  personName,
  subnets,
  tagName,
} from "~/lib/nodes";
import { visitorsOf, visitorsText } from "~/lib/policy/describe";
import { cn } from "~/lib/utils";
import { api } from "~/trpc/react";
import { Confirm } from "../app/confirm";
import { CodeLine, CopyButton } from "../app/copy-button";
import { FormDialog, FormRow } from "../app/form-dialog";
import { useDraft } from "../config/draft";
import { TagPicker } from "../policy/tag-picker";
import { useNetwork, usePolicy, useTags } from "../policy/use-policy";

export function NodeDetail({
  node,
  onClose,
}: {
  node: HsNode;
  onClose: () => void;
}) {
  const { isAdmin } = useDraft();
  const utils = api.useUtils();
  const status = api.status.get.useQuery().data;
  const refresh = () => utils.nodes.list.invalidate();
  const setRoutes = api.nodes.setRoutes.useMutation({ onSuccess: refresh });
  const setExpiry = api.nodes.setExpiry.useMutation({ onSuccess: refresh });
  const approve = api.nodes.approve.useMutation({ onSuccess: refresh });
  const update = api.nodes.updateClient.useMutation({
    onSuccess: ({ started }) => {
      if (!started) return;
      toast.success(`${node.name} holt sich jetzt die neue Version.`);
      return refresh();
    },
  });
  const remove = api.nodes.delete.useMutation({ onSuccess: refresh });
  const [dialog, setDialog] = useState<
    "rename" | "tags" | "logout" | "delete" | null
  >(null);

  const target = { id: node.id, name: node.name };
  const fqdn = status?.baseDomain ? `${node.name}.${status.baseDomain}` : null;
  const routes = [
    ...new Set([
      ...subnets(node.advertisedRoutes),
      ...subnets(node.enabledRoutes),
    ]),
  ];
  const exit = offersExit(node) || isExitNode(node);
  const toggleRoute = (route: string[], on: boolean) =>
    setRoutes.mutate({
      node: target,
      routes: on
        ? [...new Set([...node.enabledRoutes, ...route])]
        : node.enabledRoutes.filter((r) => !route.includes(r)),
    });
  /** Zeigt schon den Zielzustand, solange die Anfrage läuft. */
  const enabled = (route: string) =>
    (setRoutes.isPending
      ? setRoutes.variables.routes
      : node.enabledRoutes
    ).includes(route);
  const neverExpires = setExpiry.isPending
    ? setExpiry.variables.expiry === null
    : node.expiry === null;

  return (
    <div className="px-6 pt-8 pb-10">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-semibold tracking-tight break-words">
            {node.name}
          </h2>
          <p className="text-muted-foreground">
            {node.online
              ? "Online"
              : node.lastSeen
                ? `Zuletzt online ${ago(node.lastSeen)}`
                : "Noch nie online"}
            , dabei seit {monthYear(node.created)}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Schließen"
          onClick={onClose}
        >
          <X />
        </Button>
      </div>

      <div className="mt-5">
        {!node.approved && (
          <Row
            title="Wartet auf Freigabe"
            text="Das Gerät kommt erst ins Netz, wenn du es zulässt."
          >
            {isAdmin && (
              <Button
                disabled={approve.isPending}
                onClick={() => approve.mutate({ node: target })}
              >
                Zulassen
              </Button>
            )}
          </Row>
        )}
        <Fact label="Erreichbar unter">
          <ul className="space-y-1">
            {[fqdn, ...node.addresses]
              .filter((a) => a !== null)
              .map((address, i) => (
                <li key={address} className="flex items-center gap-2">
                  <span
                    className={cn(
                      "min-w-0 flex-1 break-all",
                      i > 0 && "text-muted-foreground",
                    )}
                  >
                    {address}
                  </span>
                  <CopyButton
                    text={address}
                    label={`${address} kopieren`}
                    size="icon-sm"
                    variant="ghost"
                  />
                </li>
              ))}
          </ul>
        </Fact>

        <Fact
          label={
            node.owner && !node.tags.length ? "Gehört" : "Gekennzeichnet als"
          }
          action={
            isAdmin && (
              <Button variant="outline" onClick={() => setDialog("tags")}>
                {node.tags.length ? "Ändern" : "Tag geben"}
              </Button>
            )
          }
        >
          {node.tags.length
            ? listing(node.tags.map(tagName))
            : node.owner
              ? personName(node.owner)
              : "Niemandem"}
        </Fact>

        {node.clientVersion && (
          <Fact
            label="System"
            action={
              isAdmin &&
              node.updateAvailable && (
                <Button
                  variant="outline"
                  disabled={update.isPending || !node.online}
                  onClick={() => update.mutate({ node: target })}
                >
                  Aktualisieren
                </Button>
              )
            }
          >
            {[node.os, `Tailscale ${node.clientVersion}`]
              .filter(Boolean)
              .join(", ")}
          </Fact>
        )}
        {update.data?.started === false && node.updateAvailable && (
          <div role="status" className="space-y-3 pb-4">
            <p>
              Dieses Gerät nimmt noch keine Updates aus der Ferne an. Führe
              darauf einmal diesen Befehl aus. Danach aktualisiert es sich auch
              von selbst.
            </p>
            <CodeLine
              text="sudo tailscale set --auto-update"
              label="Befehl kopieren"
            />
          </div>
        )}

        {routes.map((route) => (
          <Row
            key={route}
            title={`${route} freigeben`}
            text={
              node.advertisedRoutes.includes(route)
                ? "Andere Geräte erreichen dieses Netz über dieses Gerät."
                : "Erlaubt, aber das Gerät bietet das Netz gerade nicht an."
            }
            htmlFor={`route-${route}`}
          >
            <Switch
              id={`route-${route}`}
              checked={enabled(route)}
              disabled={!isAdmin || setRoutes.isPending}
              onCheckedChange={(on) => toggleRoute([route], on)}
            />
          </Row>
        ))}
        {!routes.length && (
          <Row
            title="Ein Netz freigeben"
            text={
              <>
                Dieses Gerät bietet das nicht an.{" "}
                <HowTo
                  text="Führe auf dem Gerät diesen Befehl aus und setze den Adressbereich deines Netzes ein. Danach kannst du ihn hier erlauben."
                  command="sudo tailscale set --advertise-routes=192.168.178.0/24"
                />
              </>
            }
          >
            <Switch disabled checked={false} aria-label="Ein Netz freigeben" />
          </Row>
        )}
        <Row
          title="Als Exit-Node anbieten"
          htmlFor="exit"
          text={
            exit ? (
              "Andere Geräte können darüber ins Internet gehen."
            ) : (
              <>
                Dieses Gerät bietet das nicht an.{" "}
                <HowTo
                  text="Führe auf dem Gerät diesen Befehl aus. Danach kannst du es hier erlauben."
                  command="sudo tailscale set --advertise-exit-node"
                />
              </>
            )
          }
        >
          <Switch
            id="exit"
            checked={exit && (enabled("0.0.0.0/0") || enabled("::/0"))}
            disabled={!isAdmin || !exit || setRoutes.isPending}
            onCheckedChange={(on) =>
              toggleRoute(
                on
                  ? ["0.0.0.0/0", "::/0"]
                  : node.enabledRoutes.filter(isExitRoute),
                on,
              )
            }
          />
        </Row>

        {node.tags.length === 0 && (
          <Row
            title="Anmeldung läuft nie ab"
            htmlFor="expiry"
            text={
              node.expiry
                ? node.expired
                  ? "Die Anmeldung ist abgelaufen. Melde das Gerät neu an."
                  : `Muss sich am ${date(node.expiry)} neu anmelden.`
                : "Praktisch für Geräte ohne Bildschirm."
            }
          >
            <Switch
              id="expiry"
              checked={neverExpires}
              disabled={!isAdmin || node.expired || setExpiry.isPending}
              onCheckedChange={(on) =>
                setExpiry.mutate({
                  node: target,
                  expiry: on ? null : inDays(180),
                })
              }
            />
          </Row>
        )}

        <Access node={node} />

        {isAdmin && (
          <div className="flex flex-wrap gap-2 border-t pt-5">
            <Button variant="outline" onClick={() => setDialog("rename")}>
              Umbenennen
            </Button>
            {node.tags.length === 0 && !node.expired && (
              <Button variant="outline" onClick={() => setDialog("logout")}>
                Abmelden
              </Button>
            )}
            <Button variant="destructive" onClick={() => setDialog("delete")}>
              Entfernen
            </Button>
          </div>
        )}
      </div>

      {dialog === "rename" && (
        <RenameDialog
          node={node}
          domain={status?.baseDomain}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "tags" && (
        <TagsDialog node={node} onClose={() => setDialog(null)} />
      )}
      <Confirm
        open={dialog === "logout"}
        onOpenChange={() => setDialog(null)}
        title={`${node.name} abmelden?`}
        confirm="Abmelden"
        onConfirm={() => setExpiry.mutateAsync({ node: target, expiry: "now" })}
      >
        Das Gerät verliert sofort den Zugang. Name und Adresse bleiben
        reserviert, bis es sich wieder anmeldet.
      </Confirm>
      <Confirm
        open={dialog === "delete"}
        onOpenChange={() => setDialog(null)}
        title={`${node.name} entfernen?`}
        confirm="Entfernen"
        destructive
        onConfirm={async () => {
          await remove.mutateAsync({ node: target });
          onClose();
        }}
      >
        Das Gerät verliert sofort den Zugang und verschwindet aus der Liste. Um
        es zurückzuholen, musst du es neu hinzufügen.
      </Confirm>
    </div>
  );
}

function Fact({
  label,
  action,
  children,
}: {
  label: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-4 border-t py-4">
      <div className="min-w-0 flex-1">
        <p className="text-muted-foreground text-sm">{label}</p>
        <div className="break-words">{children}</div>
      </div>
      {action}
    </div>
  );
}

function Row({
  title,
  text,
  htmlFor,
  children,
}: {
  title: string;
  text: React.ReactNode;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-5 border-t py-4">
      <div className="min-w-0 flex-1">
        <label htmlFor={htmlFor} className="font-medium break-words">
          {title}
        </label>
        <p className="text-muted-foreground text-sm">{text}</p>
      </div>
      {children}
    </div>
  );
}

function HowTo({ text, command }: { text: string; command: string }) {
  return (
    <Popover>
      <PopoverTrigger className="text-foreground rounded underline underline-offset-3">
        So schaltest du es ein
      </PopoverTrigger>
      <PopoverContent className="w-88 max-w-[calc(100vw-2rem)] space-y-3 p-4">
        <p>{text}</p>
        <CodeLine text={command} label="Befehl kopieren" />
      </PopoverContent>
    </Popover>
  );
}

function Access({ node }: { node: HsNode }) {
  const { query, policy, error } = usePolicy();
  const net = useNetwork();
  const text = useMemo(
    () => visitorsText(visitorsOf(policy, net, node.id)),
    [policy, net, node.id],
  );
  if (!query.data || error) return null;
  return (
    <Row title="Wer darf zugreifen?" text={text}>
      <Button asChild variant="outline">
        <Link href={`/zugriff?ansicht=karte&geraet=${node.id}`}>Ansehen</Link>
      </Button>
    </Row>
  );
}

function RenameDialog({
  node,
  domain,
  onClose,
}: {
  node: HsNode;
  domain?: string;
  onClose: () => void;
}) {
  const utils = api.useUtils();
  const rename = api.nodes.rename.useMutation({
    onSuccess: () => utils.nodes.list.invalidate(),
  });
  const [name, setName] = useState(node.name);
  const clean = name.trim().toLowerCase();
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={`${node.name} umbenennen`}
      submit="Umbenennen"
      disabled={!clean || clean === node.name}
      onSubmit={() =>
        rename.mutateAsync({
          node: { id: node.id, name: node.name },
          name: clean,
        })
      }
    >
      <FormRow
        label="Name"
        htmlFor="node-name"
        help={
          domain && clean
            ? `Danach erreichst du das Gerät unter ${clean}.${domain}. Der alte Name gilt nicht mehr.`
            : "Kleinbuchstaben, Ziffern und Bindestriche."
        }
      >
        <Input
          id="node-name"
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

function TagsDialog({ node, onClose }: { node: HsNode; onClose: () => void }) {
  const utils = api.useUtils();
  const { ensure } = useTags();
  const setTags = api.nodes.setTags.useMutation({
    onSuccess: () => utils.nodes.list.invalidate(),
  });
  const [tags, setLocal] = useState(node.tags);
  const same = [...tags].sort().join() === [...node.tags].sort().join();
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={`Tags für ${node.name}`}
      description={
        node.tags.length
          ? "Tags sagen, wofür ein Gerät da ist. Zugriffsregeln können sich darauf beziehen."
          : "Mit einem Tag gehört das Gerät niemandem mehr persönlich, zum Beispiel weil es ein Server für alle ist. Regeln für eine Person gelten dann nicht mehr. Zurück geht das nur, indem du das Gerät neu anmeldest."
      }
      submit={node.tags.length ? "Speichern" : "Tag geben"}
      disabled={same || tags.length === 0}
      onSubmit={async () => {
        await ensure(tags);
        await setTags.mutateAsync({
          node: { id: node.id, name: node.name },
          tags,
        });
      }}
    >
      <TagPicker value={tags} onChange={setLocal} />
      {node.tags.length > 0 && tags.length === 0 && (
        <p className="text-muted-foreground text-sm">
          Mindestens ein Tag muss bleiben.
        </p>
      )}
    </FormDialog>
  );
}
