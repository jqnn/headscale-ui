"use client";

import { Plus, Search } from "lucide-react";
import { memo, useDeferredValue, useMemo, useState } from "react";

import { useI18n, type I18n } from "~/i18n";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Sheet, SheetContent, SheetTitle } from "~/components/ui/sheet";
import { Skeleton } from "~/components/ui/skeleton";
import { useMedia } from "~/hooks/use-media";
import { useParam } from "~/hooks/use-param";

import type { HsNode } from "~/lib/headscale-types";
import { groupNodes, isExitNode, searchNodes } from "~/lib/nodes";
import { cn } from "~/lib/utils";
import { api } from "~/trpc/react";
import { Avatar } from "../app/avatar";
import { Empty, Notice, Page, PageHeader } from "../app/page";
import { useDraft } from "../config/draft";
import { AddDevice } from "./add-device";
import { Attention } from "./attention";
import { NodeDetail } from "./detail";
import { NodeIcon, OnlineDot } from "./node-icon";

function headline(nodes: HsNode[], { t }: I18n) {
  const online = nodes.filter((n) => n.online).length;
  return t("devices.headline", {
    total: nodes.length,
    online,
    state: online === nodes.length ? "all" : "some",
  });
}

export function Devices() {
  const i18n = useI18n();
  const { t, ago } = i18n;
  const { isAdmin } = useDraft();
  const query = api.nodes.list.useQuery(undefined, { refetchInterval: 5000 });
  const nodes = query.data;
  const [selectedId, select] = useParam("device");
  const [adding, setAdding] = useParam("new");
  const [initial] = useParam("search");
  const [search, setSearch] = useState(initial ?? "");
  const deferred = useDeferredValue(search);
  const wide = useMedia("(min-width: 80rem)");

  const found = useMemo(
    () => searchNodes(nodes ?? [], deferred),
    [nodes, deferred],
  );
  const groups = useMemo(() => groupNodes(found, i18n), [found, i18n]);
  const selected = nodes?.find((n) => n.id === selectedId);
  const close = () => select(null);

  return (
    <div className="flex">
      <div className="min-w-0 flex-1">
        <Page>
          <PageHeader
            title={nodes ? headline(nodes, i18n) : t("nav.devices")}
            actions={
              isAdmin && (
                <Button onClick={() => setAdding("1")}>
                  <Plus />
                  {t("devices.add")}
                </Button>
              )
            }
          />
          {query.error && !nodes && (
            <Notice tone="error">{query.error.message}</Notice>
          )}
          {!nodes && !query.error && <ListSkeleton />}
          {nodes && !adding && <Attention nodes={nodes} />}
          {nodes && nodes.length > 7 && (
            <div className="relative mb-6">
              <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
              <Input
                type="search"
                aria-label={t("devices.filter")}
                placeholder={t("devices.filterPlaceholder")}
                className="pl-9"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          )}
          {nodes?.length === 0 && (
            <Empty
              title={t("devices.empty")}
              action={
                isAdmin && (
                  <Button onClick={() => setAdding("1")}>
                    <Plus />
                    {t("devices.addFirst")}
                  </Button>
                )
              }
            >
              {t("devices.emptyText")}
            </Empty>
          )}
          {nodes && nodes.length > 0 && found.length === 0 && (
            <Empty
              title={t("devices.noMatch", { search: deferred })}
              action={
                <Button variant="outline" onClick={() => setSearch("")}>
                  {t("devices.showAll")}
                </Button>
              }
            />
          )}
          <div className="space-y-6">
            {groups.map((group) => (
              <section key={group.id} aria-label={group.title}>
                <h2 className="mb-1 flex items-center gap-3 font-semibold">
                  <Avatar name={group.title} kind={group.kind} />
                  {group.title}
                </h2>
                <ul>
                  {group.nodes.map((node) => (
                    <li key={node.id} className="lazy-row -mx-3">
                      <NodeRow
                        node={node}
                        active={node.id === selectedId}
                        seen={
                          node.online
                            ? null
                            : node.lastSeen
                              ? ago(node.lastSeen)
                              : t("devices.neverOnline")
                        }
                        onSelect={select}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </Page>
      </div>

      {selected &&
        (wide ? (
          <aside
            aria-label={t("devices.details", { name: selected.name })}
            className="sticky top-0 h-dvh w-[25rem] shrink-0 overflow-y-auto border-l"
          >
            <NodeDetail key={selected.id} node={selected} onClose={close} />
          </aside>
        ) : (
          <Sheet open onOpenChange={(open) => !open && close()}>
            <SheetContent
              showCloseButton={false}
              aria-describedby={undefined}
              className="gap-0 overflow-y-auto text-[0.9375rem] data-[side=right]:w-full data-[side=right]:sm:max-w-md"
            >
              <SheetTitle className="sr-only">{selected.name}</SheetTitle>
              <NodeDetail key={selected.id} node={selected} onClose={close} />
            </SheetContent>
          </Sheet>
        ))}
      {adding && nodes && (
        <AddDevice
          existing={nodes}
          onClose={() => setAdding(null)}
          onShow={(id) => {
            setAdding(null);
            select(id);
          }}
        />
      )}
    </div>
  );
}

/** Memoized so that with many devices only changed rows are rendered again. */
const NodeRow = memo(function NodeRow({
  node,
  active,
  seen,
  onSelect,
}: {
  node: HsNode;
  active: boolean;
  /** When the device was last online, if it is offline right now. */
  seen: string | null;
  onSelect: (id: string | null) => void;
}) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={() => onSelect(active ? null : node.id)}
      aria-pressed={active}
      className={cn(
        "flex h-11 w-full items-center gap-3.5 rounded-[9px] px-3 text-left",
        active ? "bg-secondary" : "hover:bg-muted",
      )}
    >
      <span className="relative ml-1">
        <NodeIcon
          node={node}
          className={cn("size-5", !node.online && "opacity-60")}
        />
        <OnlineDot
          online={node.online}
          className="absolute -right-1.5 -bottom-1"
        />
      </span>
      <span className="flex min-w-0 flex-1 items-center gap-2.5">
        <span
          className={cn("truncate", !node.online && "text-muted-foreground")}
        >
          {node.name}
        </span>
        {isExitNode(node) && (
          <Badge variant="secondary" className="bg-foreground/8">
            {t("devices.exitNode")}
          </Badge>
        )}
        {node.expired && (
          <Badge variant="secondary" className="bg-foreground/8">
            {t("devices.signedOut")}
          </Badge>
        )}
        {node.updateAvailable && (
          <Badge variant="secondary" className="bg-foreground/8">
            {t("devices.updateBadge")}
          </Badge>
        )}
      </span>
      <span className="text-muted-foreground w-28 max-sm:hidden">
        {node.addresses[0]}
      </span>
      {/* A minute can tick over between server and browser. */}
      <span
        suppressHydrationWarning
        className="text-muted-foreground w-28 shrink-0 text-right max-sm:w-auto"
      >
        {seen}
      </span>
    </button>
  );
});

function ListSkeleton() {
  const { t } = useI18n();
  return (
    <div className="space-y-3" aria-label={t("devices.loading")}>
      {[60, 45, 70, 50, 65].map((width, i) => (
        <Skeleton key={i} className="h-9" style={{ width: `${width}%` }} />
      ))}
    </div>
  );
}
