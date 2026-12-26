"use client";

import { ChevronDown, X } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { useI18n, type MessageKey } from "~/i18n";
import { Button } from "~/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "~/components/ui/collapsible";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "~/components/ui/popover";
import { Switch } from "~/components/ui/switch";
import { obstaclesOf, type Obstacle } from "~/lib/connection";
import { inDays } from "~/lib/format";
import type { HsConnection, HsNode } from "~/lib/headscale-types";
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
import { NODE_NAME, problemWith } from "~/lib/validate";
import { api } from "~/trpc/react";
import { Confirm } from "../app/confirm";
import { CodeLine, CopyButton } from "../app/copy-button";
import { FormDialog, TextField } from "../app/form-dialog";
import { RetryButton } from "../app/failure";
import { Line } from "../app/skeletons";
import { useCan } from "../app/viewer";
import { TagPicker } from "../policy/tag-picker";
import { useNetwork, usePolicy, useTags } from "../policy/use-policy";
import { AddressDialog } from "./address";
import { BlockDialog, useBlocking } from "./block";

export function NodeDetail({
  node,
  onClose,
}: {
  node: HsNode;
  onClose: () => void;
}) {
  const { t, monthYear, listing, date, ago } = useI18n();
  const can = useCan();
  const person = api.users.own.useQuery(undefined, {
    enabled: !can("devices"),
  }).data;
  const mayManage =
    can("devices") ||
    (!!person && node.owner?.id === person.id && !node.tags.length);
  const utils = api.useUtils();
  const status = api.status.get.useQuery().data;
  const refresh = () => utils.nodes.list.invalidate();
  /**
   * Switches show the new state right away and save in the background, one
   * after the other. If that fails they jump back, and a message says why.
   */
  const inBackground = {
    scope: { id: `node-${node.id}` },
    meta: { undone: true },
    onSuccess: refresh,
    onError: () => void refresh(),
  };
  const setRoutes = api.nodes.setRoutes.useMutation(inBackground);
  const setExpiry = api.nodes.setExpiry.useMutation(inBackground);
  const logout = api.nodes.setExpiry.useMutation({ onSuccess: refresh });
  const approve = api.nodes.approve.useMutation({ onSuccess: refresh });
  const update = api.nodes.updateClient.useMutation({
    onSuccess: ({ started }) => {
      if (!started) return;
      toast.success(t("device.updating", { name: node.name }));
      return refresh();
    },
  });
  const remove = api.nodes.delete.useMutation({ onSuccess: refresh });
  const [dialog, setDialog] = useState<
    "rename" | "address" | "tags" | "logout" | "block" | "delete" | null
  >(null);
  const ranges = api.nodes.addressRanges.useQuery(undefined, {
    enabled: can("admin"),
    staleTime: 60_000,
    meta: { quiet: true },
  }).data;
  const blocking = useBlocking();
  const connection = api.nodes.connection.useQuery(
    { id: node.id },
    // Offline devices only have old news.
    {
      enabled: blocking && node.online && node.approved,
      refetchInterval: 15_000,
      meta: { quiet: true },
    },
  );

  const target = { id: node.id, name: node.name };
  const fqdn = status?.baseDomain ? `${node.name}.${status.baseDomain}` : null;
  const routes = [
    ...new Set([
      ...subnets(node.advertisedRoutes),
      ...subnets(node.enabledRoutes),
    ]),
  ];
  const exit = offersExit(node) || isExitNode(node);
  /** What is wanted, even while the request for it is still running. */
  const wanted = setRoutes.isPending
    ? setRoutes.variables.routes
    : node.enabledRoutes;
  const toggleRoute = (route: string[], on: boolean) =>
    setRoutes.mutate({
      node: target,
      routes: on
        ? [...new Set([...wanted, ...route])]
        : wanted.filter((r) => !route.includes(r)),
    });
  const enabled = (route: string) => wanted.includes(route);
  const neverExpires = setExpiry.isPending
    ? setExpiry.variables.expiry === null
    : node.expiry === null;

  return (
    <div className="px-6 pt-8 pb-10">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2
            className="line-clamp-2 text-xl font-semibold tracking-tight wrap-anywhere"
            title={node.name}
          >
            {node.name}
          </h2>
          <p className="text-muted-foreground">
            {t("device.since", {
              state: node.online
                ? t("device.online")
                : node.lastSeen
                  ? t("device.lastOnline", { when: ago(node.lastSeen) })
                  : t("device.neverOnline"),
              date: monthYear(node.created),
            })}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t("common.close")}
          onClick={onClose}
        >
          <X />
        </Button>
      </div>

      <div className="mt-5">
        {!node.approved && (
          <Row
            title={node.blocked ? t("block.blocked") : t("device.pending")}
            text={
              node.blocked
                ? t("block.since", { date: date(node.blocked) })
                : t("device.pendingText")
            }
          >
            {can("devices") && (
              <Button
                busy={approve.isPending}
                onClick={() => approve.mutate({ node: target })}
              >
                {node.blocked ? t("block.unblock") : t("attention.approve")}
              </Button>
            )}
          </Row>
        )}
        <Fact label={t("device.reachable")}>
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
                  {ranges && address === node.addresses[0] && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setDialog("address")}
                    >
                      {t("device.newAddress")}
                    </Button>
                  )}
                  <CopyButton
                    text={address}
                    label={t("common.copyItem", { name: address })}
                    size="icon-sm"
                    variant="ghost"
                  />
                </li>
              ))}
          </ul>
        </Fact>

        <Fact
          label={
            node.owner && !node.tags.length
              ? t("device.owner")
              : t("device.tagged")
          }
          action={
            can("routes") && (
              <Button variant="outline" onClick={() => setDialog("tags")}>
                {node.tags.length ? t("common.change") : t("device.giveTag")}
              </Button>
            )
          }
        >
          {node.tags.length
            ? listing(node.tags.map(tagName))
            : node.owner
              ? personName(node.owner)
              : t("device.ownerless")}
        </Fact>

        {node.clientVersion && (
          <Fact
            label={t("device.system")}
            action={
              can("devices") &&
              node.updateAvailable && (
                <Button
                  variant="outline"
                  busy={update.isPending}
                  disabled={!node.online}
                  onClick={() => update.mutate({ node: target })}
                >
                  {t("device.update")}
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
            <p>{t("device.noRemoteUpdate")}</p>
            <CodeLine
              text="sudo tailscale set --auto-update"
              label={t("common.copyCommand")}
            />
          </div>
        )}

        {connection.isEnabled && !connection.error && (
          <Fact label={t("connection.title")}>
            {connection.data ? (
              <Verdict connection={connection.data} />
            ) : (
              <span className="appear-late block">
                <Line className="w-56" />
              </span>
            )}
          </Fact>
        )}

        {routes.map((route) => (
          <Row
            key={route}
            title={t("device.shareRoute", { route })}
            text={
              node.advertisedRoutes.includes(route)
                ? t("device.shareRouteText")
                : t("device.routeGone")
            }
            htmlFor={`route-${route}`}
          >
            <Switch
              id={`route-${route}`}
              checked={enabled(route)}
              disabled={!can("routes")}
              onCheckedChange={(on) => toggleRoute([route], on)}
            />
          </Row>
        ))}
        {!routes.length && (
          <Row
            title={t("device.shareNetwork")}
            text={t.rich("device.notOffered", {
              howto: () => (
                <HowTo
                  text={t("device.shareHowTo")}
                  command="sudo tailscale set --advertise-routes=192.168.178.0/24"
                />
              ),
            })}
          >
            <Switch
              disabled
              checked={false}
              aria-label={t("device.shareNetwork")}
            />
          </Row>
        )}
        <Row
          title={t("addDevice.exitNode")}
          htmlFor="exit"
          text={
            exit
              ? t("addDevice.exitNodeHelp")
              : t.rich("device.notOffered", {
                  howto: () => (
                    <HowTo
                      text={t("device.exitHowTo")}
                      command="sudo tailscale set --advertise-exit-node"
                    />
                  ),
                })
          }
        >
          <Switch
            id="exit"
            checked={exit && (enabled("0.0.0.0/0") || enabled("::/0"))}
            disabled={!can("routes") || !exit}
            onCheckedChange={(on) =>
              toggleRoute(
                on ? ["0.0.0.0/0", "::/0"] : wanted.filter(isExitRoute),
                on,
              )
            }
          />
        </Row>

        {node.tags.length === 0 && (
          <Row
            title={t("device.neverExpires")}
            htmlFor="expiry"
            text={
              node.expiry
                ? node.expired
                  ? t("device.expired")
                  : t("device.expires", { date: date(node.expiry) })
                : t("device.neverExpiresText")
            }
          >
            <Switch
              id="expiry"
              checked={neverExpires}
              disabled={!can("devices") || node.expired}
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
        <Technical node={node} connection={connection.data} />

        {mayManage && (
          <div className="flex flex-wrap gap-2 border-t pt-5">
            <Button variant="outline" onClick={() => setDialog("rename")}>
              {t("common.rename")}
            </Button>
            {node.tags.length === 0 && !node.expired && !node.blocked && (
              <Button variant="outline" onClick={() => setDialog("logout")}>
                {t("app.signOut")}
              </Button>
            )}
            {blocking && !node.blocked && (
              <Button variant="outline" onClick={() => setDialog("block")}>
                {t("block.block")}
              </Button>
            )}
            <Button variant="destructive" onClick={() => setDialog("delete")}>
              {t("common.remove")}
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
      {dialog === "address" && ranges && (
        <AddressDialog
          node={node}
          ranges={ranges}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "tags" && (
        <TagsDialog node={node} onClose={() => setDialog(null)} />
      )}
      {dialog === "block" && (
        <BlockDialog node={node} onClose={() => setDialog(null)} />
      )}
      <Confirm
        open={dialog === "logout"}
        onOpenChange={() => setDialog(null)}
        title={t("device.signOutAsk", { name: node.name })}
        confirm={t("app.signOut")}
        onConfirm={() => logout.mutateAsync({ node: target, expiry: "now" })}
      >
        {t("device.signOutText")}
      </Confirm>
      <Confirm
        open={dialog === "delete"}
        onOpenChange={() => setDialog(null)}
        title={t("common.removeAsk", { name: node.name })}
        confirm={t("common.remove")}
        destructive
        onConfirm={async () => {
          await remove.mutateAsync({ node: target });
          onClose();
        }}
      >
        {t("device.removeText")}
      </Confirm>
    </div>
  );
}

const FIXES: Record<Obstacle, { fix: MessageKey; command?: string }> = {
  shields: {
    fix: "connection.shieldsFix",
    command: "sudo tailscale set --shields-up=false",
  },
  udp: { fix: "connection.udpFix" },
  nat: { fix: "connection.natFix" },
};

/** What keeps others from reaching the device directly, and what helps. */
function Verdict({ connection }: { connection: HsConnection }) {
  const { t, text } = useI18n();
  const found = obstaclesOf(connection);
  if (!found) return t("connection.unknown");
  if (!found.length) return t("connection.good");
  return (
    <ul className="space-y-2">
      {found.map((obstacle) => {
        const { fix, command } = FIXES[obstacle];
        return (
          <li key={obstacle}>
            {t(`connection.${obstacle}`)}{" "}
            <HowTo
              label={t("connection.fix")}
              text={text(fix)}
              command={command}
            />
          </li>
        );
      })}
    </ul>
  );
}

/** Rarely needed, but useful when looking for problems. */
function Technical({
  node,
  connection,
}: {
  node: HsNode;
  connection: HsConnection | null | undefined;
}) {
  const { t, dateTime } = useI18n();
  const facts: [string, string | null, boolean?][] = [
    [t("device.id"), node.id],
    [t("device.hostname"), node.hostname, true],
    [t("device.joined"), dateTime(node.created)],
    [
      t("device.lastSeen"),
      node.online
        ? t("device.now")
        : node.lastSeen
          ? dateTime(node.lastSeen)
          : t("device.neverOnline"),
    ],
    [
      t("device.validUntil"),
      node.expiry ? dateTime(node.expiry) : t("device.forever"),
    ],
    [
      t("device.joinedBy"),
      node.registerMethod
        ? t(`device.methods.${node.registerMethod}`)
        : t("device.methods.unknown"),
    ],
    ...(connection
      ? ([
          [t("connection.endpoints"), connection.endpoints.join(", "), true],
          [
            t("connection.ipv6"),
            connection.ipv6 ? t("common.yes") : t("common.no"),
          ],
          [
            t("connection.mapping"),
            connection.portMapping ? t("common.yes") : t("common.no"),
          ],
        ] satisfies [string, string, boolean?][])
      : []),
    [t("device.nodeKey"), node.nodeKey, true],
    [t("device.machineKey"), node.machineKey, true],
  ];
  return (
    <Collapsible className="border-t py-4">
      <CollapsibleTrigger className="group flex w-full items-center gap-1.5 rounded-md text-left font-medium">
        {t("device.technical")}
        <ChevronDown className="text-muted-foreground size-4 transition-transform group-data-open:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <dl className="mt-3 space-y-3">
          {facts.map(
            ([label, value, copy]) =>
              value && (
                <div key={label} className="flex items-end gap-2">
                  <div className="min-w-0 flex-1">
                    <dt className="text-muted-foreground text-sm">{label}</dt>
                    <dd className="break-all">{value}</dd>
                  </div>
                  {copy && (
                    <CopyButton
                      text={value}
                      label={t("common.copyItem", { name: label })}
                      size="icon-sm"
                      variant="ghost"
                    />
                  )}
                </div>
              ),
          )}
        </dl>
      </CollapsibleContent>
    </Collapsible>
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
        <div className="wrap-anywhere">{children}</div>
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
        <label htmlFor={htmlFor} className="font-medium wrap-anywhere">
          {title}
        </label>
        <p className="text-muted-foreground text-sm">{text}</p>
      </div>
      {children}
    </div>
  );
}

function HowTo({
  label,
  text,
  command,
}: {
  label?: string;
  text: string;
  command?: string;
}) {
  const { t } = useI18n();
  return (
    <Popover>
      <PopoverTrigger className="text-foreground rounded underline underline-offset-3">
        {label ?? t("device.howTo")}
      </PopoverTrigger>
      <PopoverContent className="w-88 max-w-[calc(100vw-2rem)] space-y-3 p-4">
        <p>{text}</p>
        {command && <CodeLine text={command} label={t("common.copyCommand")} />}
      </PopoverContent>
    </Popover>
  );
}

function Access({ node }: { node: HsNode }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { query, policy, error } = usePolicy();
  const net = useNetwork();
  const can = useCan();
  const text = useMemo(
    () => visitorsText(visitorsOf(policy, net, node.id, i18n), i18n),
    [policy, net, node.id, i18n],
  );
  // Members do not see the rules, and broken ones cannot be explained.
  if (!can("read") || error) return null;
  if (!query.data)
    return (
      <Row
        title={t("device.access")}
        text={
          query.error ? (
            t("failure.rules")
          ) : (
            <span className="appear-late block">
              <Line className="w-48" />
            </span>
          )
        }
      >
        {query.error && (
          <RetryButton onRetry={query.refetch} variant="outline" />
        )}
      </Row>
    );
  return (
    <Row title={t("device.access")} text={text}>
      <Button asChild variant="outline">
        <Link href={`/access?view=map&device=${node.id}`}>
          {t("common.view")}
        </Link>
      </Button>
    </Row>
  );
}

export function RenameDialog({
  node,
  domain,
  onClose,
}: {
  node: HsNode;
  domain?: string;
  onClose: () => void;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const utils = api.useUtils();
  const rename = api.nodes.rename.useMutation({
    onSuccess: () => utils.nodes.list.invalidate(),
  });
  const [name, setName] = useState(node.name);
  const clean = name.trim().toLowerCase();
  const problem = problemWith(clean, NODE_NAME, "errors.nodeName", i18n);
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={t("common.renameItem", { name: node.name })}
      submit={t("common.rename")}
      disabled={!clean || !!problem || clean === node.name}
      onSubmit={() =>
        rename.mutateAsync({
          node: { id: node.id, name: node.name },
          name: clean,
        })
      }
    >
      <TextField
        id="node-name"
        label={t("common.name")}
        help={
          domain && clean
            ? t("device.renameText", { name: `${clean}.${domain}` })
            : t("device.nameRules")
        }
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

function TagsDialog({ node, onClose }: { node: HsNode; onClose: () => void }) {
  const { t } = useI18n();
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
      title={t("device.tagsOf", { name: node.name })}
      description={
        node.tags.length ? t("device.tagsText") : t("device.tagsWarning")
      }
      submit={node.tags.length ? t("common.save") : t("device.giveTag")}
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
          {t("device.tagRequired")}
        </p>
      )}
    </FormDialog>
  );
}
