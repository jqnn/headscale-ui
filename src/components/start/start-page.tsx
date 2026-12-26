"use client";

import {
  Ban,
  LogOut,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useState } from "react";

import { useI18n } from "~/i18n";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import type { HsNode } from "~/lib/headscale-types";
import { api } from "~/trpc/react";
import { Confirm } from "../app/confirm";
import { CopyButton } from "../app/copy-button";
import { Loaded } from "../app/loaded";
import { Empty, Page, PageHeader } from "../app/page";
import { RowsSkeleton } from "../app/skeletons";
import { useCan, useViewer } from "../app/viewer";
import { AddDevice } from "../nodes/add-device";
import { BlockDialog, useBlocking } from "../nodes/block";
import { RenameDialog } from "../nodes/detail";
import { NodeIcon, OnlineDot } from "../nodes/node-icon";
import { JoinKeys } from "../settings/join-keys";
import { OwnPassword } from "../settings/own-password";
import { SecondFactor } from "../settings/second-factor";

/** Own devices and keys. For members this is the whole interface. */
export function StartPage() {
  const { t } = useI18n();
  const viewer = useViewer();
  const can = useCan();
  const person = api.users.own.useQuery();
  const query = api.nodes.list.useQuery(undefined, {
    refetchInterval: 5000,
    enabled: !!person.data,
  });
  const [adding, setAdding] = useState(false);
  const own = person.data;
  const mine = (list: HsNode[]) =>
    list.filter((n) => n.owner?.id === own?.id && !n.tags.length);
  const nodes = own && query.data && mine(query.data);
  const box = {
    loading: t("devices.loading"),
    failed: t("failure.devices"),
    skeleton: <RowsSkeleton rows={2} action="w-9.5" />,
  };

  return (
    <Page>
      <PageHeader
        title={t("start.greeting", { name: viewer.name })}
        description={own ? t("start.text") : undefined}
        actions={
          own !== null && (
            <Button disabled={!nodes} onClick={() => setAdding(true)}>
              <Plus />
              {t("devices.add")}
            </Button>
          )
        }
      />
      <Loaded {...box} query={person} failed={t("failure.person")}>
        {(own) =>
          own ? (
            <>
              <Loaded {...box} query={query}>
                {(list) =>
                  mine(list).length ? (
                    <OwnDevices nodes={mine(list)} />
                  ) : (
                    <Empty
                      title={t("devices.empty")}
                      action={
                        <Button onClick={() => setAdding(true)}>
                          <Plus />
                          {t("devices.addFirst")}
                        </Button>
                      }
                    >
                      {t("start.emptyText")}
                    </Empty>
                  )
                }
              </Loaded>
              <div className="mt-8">
                <JoinKeys self={own} />
              </div>
            </>
          ) : (
            <Empty title={t("start.unlinked")}>
              {t(
                can("accounts") ? "start.unlinkedAdmin" : "start.unlinkedText",
              )}
            </Empty>
          )
        }
      </Loaded>
      {!can("read") && viewer.via === "session" && (
        <div className="mt-8">
          <OwnPassword />
          <SecondFactor />
        </div>
      )}
      {adding && own && nodes && (
        <AddDevice
          self={own}
          existing={nodes}
          onClose={() => setAdding(false)}
          onShow={() => setAdding(false)}
        />
      )}
    </Page>
  );
}

function OwnDevices({ nodes }: { nodes: HsNode[] }) {
  const { t, ago, date } = useI18n();
  const utils = api.useUtils();
  const refresh = { onSuccess: () => utils.nodes.list.invalidate() };
  const setExpiry = api.nodes.setExpiry.useMutation(refresh);
  const remove = api.nodes.delete.useMutation(refresh);
  const blocking = useBlocking();
  const domain = api.status.get.useQuery().data?.baseDomain;
  const [action, setAction] = useState<{
    kind: "rename" | "logout" | "block" | "delete";
    node: HsNode;
  } | null>(null);
  const node = action?.node;
  const target = node && { id: node.id, name: node.name };
  return (
    <>
      <ul className="divide-y border-y">
        {nodes.map((n) => (
          <li key={n.id} className="flex min-h-16 items-center gap-4 py-2.5">
            <span className="relative ml-1">
              <NodeIcon node={n} className="size-5" />
              <OnlineDot
                online={n.online}
                className="absolute -right-1.5 -bottom-1"
              />
            </span>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-2.5 font-medium">
                <span className="min-w-0 truncate" title={n.name}>
                  {n.name}
                </span>
                {!n.approved && (
                  <Badge variant="secondary">
                    {n.blocked ? t("block.blocked") : t("device.pending")}
                  </Badge>
                )}
                {n.expired && (
                  <Badge variant="secondary">{t("devices.signedOut")}</Badge>
                )}
              </p>
              <p className="text-muted-foreground text-sm">
                {[
                  n.addresses[0],
                  n.online
                    ? t("device.online")
                    : n.lastSeen
                      ? t("device.lastOnline", { when: ago(n.lastSeen) })
                      : t("device.neverOnline"),
                  !n.expired &&
                    n.expiry &&
                    t("start.signInAgain", { date: date(n.expiry) }),
                ]
                  .filter(Boolean)
                  .join(", ")}
              </p>
            </div>
            <CopyButton
              text={domain ? `${n.name}.${domain}` : (n.addresses[0] ?? n.name)}
              label={t("common.copyAddress")}
              size="icon"
              variant="ghost"
            />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t("common.editItem", { name: n.name })}
                >
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onSelect={() => setAction({ kind: "rename", node: n })}
                >
                  <Pencil />
                  {t("common.rename")}
                </DropdownMenuItem>
                {!n.expired && !n.blocked && (
                  <DropdownMenuItem
                    onSelect={() => setAction({ kind: "logout", node: n })}
                  >
                    <LogOut />
                    {t("app.signOut")}
                  </DropdownMenuItem>
                )}
                {blocking && !n.blocked && (
                  <DropdownMenuItem
                    onSelect={() => setAction({ kind: "block", node: n })}
                  >
                    <Ban />
                    {t("block.block")}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => setAction({ kind: "delete", node: n })}
                >
                  <Trash2 />
                  {t("common.remove")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </li>
        ))}
      </ul>
      {action?.kind === "rename" && (
        <RenameDialog
          node={action.node}
          domain={domain}
          onClose={() => setAction(null)}
        />
      )}
      {action?.kind === "block" && (
        <BlockDialog node={action.node} onClose={() => setAction(null)} />
      )}
      <Confirm
        open={action?.kind === "logout"}
        onOpenChange={() => setAction(null)}
        title={t("device.signOutAsk", { name: node?.name ?? "" })}
        confirm={t("app.signOut")}
        onConfirm={async () => {
          if (target)
            await setExpiry.mutateAsync({ node: target, expiry: "now" });
        }}
      >
        {t("device.signOutText")}
      </Confirm>
      <Confirm
        open={action?.kind === "delete"}
        onOpenChange={() => setAction(null)}
        title={t("common.removeAsk", { name: node?.name ?? "" })}
        confirm={t("common.remove")}
        destructive
        onConfirm={async () => {
          if (target) await remove.mutateAsync({ node: target });
        }}
      >
        {t("device.removeText")}
      </Confirm>
    </>
  );
}
