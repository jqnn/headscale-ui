"use client";

import { Check, ListChecks, Plus, Search } from "lucide-react";
import { memo, useCallback, useDeferredValue, useMemo, useState } from "react";

import { useI18n, type I18n } from "~/i18n";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Sheet, SheetContent, SheetTitle } from "~/components/ui/sheet";
import { Skeleton } from "~/components/ui/skeleton";
import { useMedia } from "~/hooks/use-media";
import { useParam } from "~/hooks/use-param";

import type { HsNode } from "~/lib/headscale-types";
import {
  filterNodes,
  goodNews,
  groupNodes,
  isExitNode,
  isUnused,
  personName,
  searchNodes,
  SORTS,
  sortNodes,
  tagName,
  type NodeFilter,
  type NodeSort,
} from "~/lib/nodes";
import { cn } from "~/lib/utils";
import { api } from "~/trpc/react";
import { Avatar } from "../app/avatar";
import { LazyGroups, LazyRows } from "../app/lazy";
import { Loaded } from "../app/loaded";
import { Empty, Notice, Page, PageHeader } from "../app/page";
import { useCan } from "../app/viewer";
import { useNetwork } from "../policy/use-policy";
import { AddDevice } from "./add-device";
import { Attention } from "./attention";
import {
  ActiveFilters,
  FilterButton,
  SortButton,
  useNodeFilter,
} from "./filter";
import { NodeDetail } from "./detail";
import { NodeIcon, OnlineDot } from "./node-icon";
import { SelectionBar, useSelecting } from "./selection";

function headline(nodes: HsNode[], { t }: I18n) {
  const online = nodes.filter((n) => n.online).length;
  return t("devices.headline", {
    total: nodes.length,
    online,
    state: online === nodes.length ? "all" : "some",
  });
}

const NONE: HsNode[] = [];
/** Height of a row (h-11) in rem. */
const ROW = 2.75;
const HEADING = "mb-1 flex items-center gap-3 font-semibold";

export function Devices() {
  const i18n = useI18n();
  const { t, ago } = i18n;
  const can = useCan();
  const query = api.nodes.list.useQuery(undefined, { refetchInterval: 5000 });
  const nodes = query.data;
  const [selectedId, select] = useParam("device");
  const [adding, setAdding] = useParam("new");
  const [initial] = useParam("search");
  const [search, setSearch] = useState(initial ?? "");
  const deferred = useDeferredValue(search);
  const wide = useMedia("(min-width: 80rem)");

  const [filter, setFilter] = useNodeFilter();
  const [sorting, setSorting] = useParam("sort");
  const { person, tag, status, routes } = filter;
  const found = useMemo(
    () =>
      searchNodes(
        filterNodes(nodes ?? [], { person, tag, status, routes }),
        deferred,
      ),
    [nodes, deferred, person, tag, status, routes],
  );
  const sort = SORTS.find((s) => s === sorting) ?? null;
  const groups = useMemo(() => groupNodes(found, i18n), [found, i18n]);
  const flat = useMemo(
    () => (sort ? sortNodes(found, sort, i18n) : []),
    [found, sort, i18n],
  );
  const { users } = useNetwork();
  const avatars = useMemo(
    () => new Map(users.map((u) => [u.id, u.avatar])),
    [users],
  );
  const selected = nodes?.find((n) => n.id === selectedId);
  const close = () => select(null);
  const selecting = useSelecting();
  /** Marked devices while several are being chosen. */
  const [chosen, setChosen] = useState<Set<string> | null>(null);
  const mark = useCallback(
    (id: string) =>
      setChosen((before) => {
        const next = new Set(before);
        if (!next.delete(id)) next.add(id);
        return next;
      }),
    [],
  );
  const choose = () => {
    close();
    setChosen(new Set());
  };
  const picking = (node: HsNode) =>
    chosen && { checked: chosen.has(node.id), onCheck: mark };
  const unused = useMemo(
    () => (can("devices") ? (nodes ?? []).filter(isUnused).length : 0),
    [nodes, can],
  );
  const unfiltered = !search && !person && !tag && !status && !routes;
  const seen = (node: HsNode) =>
    node.online
      ? null
      : node.lastSeen
        ? ago(node.lastSeen)
        : t("devices.neverOnline");

  return (
    <div className="flex flex-1">
      <div className="flex min-w-0 flex-1 flex-col">
        <Page>
          <PageHeader
            title={nodes ? headline(nodes, i18n) : t("nav.devices")}
            actions={
              can("devices") && (
                <Button
                  // The dialog has to know which devices are already there.
                  disabled={!nodes && query.error !== null}
                  onClick={() => setAdding("1")}
                >
                  <Plus />
                  {t("devices.add")}
                </Button>
              )
            }
          />
          {nodes && !adding && <Attention nodes={nodes} />}
          {nodes && selectedId && !selected && (
            // Only after a moment: right after removing a device it is normal.
            <div className="appear-late mb-6">
              <Notice
                tone="warning"
                action={
                  <Button variant="outline" onClick={close}>
                    {t("common.close")}
                  </Button>
                }
              >
                {t("devices.gone")}
              </Notice>
            </div>
          )}
          {/* While loading, the filter is already there and can be used. */}
          {(nodes ? nodes.length > 1 : !query.error) && (
            <div className="mb-6 space-y-3">
              <div className="flex gap-2">
                <div className="relative min-w-0 flex-1">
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
                <FilterButton
                  nodes={nodes ?? NONE}
                  filter={filter}
                  onChange={setFilter}
                />
                <SortButton value={sort} onChange={setSorting} />
                {selecting && (
                  <Button
                    variant="outline"
                    disabled={!nodes}
                    aria-label={t("common.select")}
                    aria-pressed={chosen !== null}
                    onClick={() => (chosen ? setChosen(null) : choose())}
                  >
                    <ListChecks />
                    <span className="max-sm:hidden">{t("common.select")}</span>
                  </Button>
                )}
              </div>
              {nodes && (
                <ActiveFilters
                  nodes={nodes}
                  filter={filter}
                  onChange={setFilter}
                />
              )}
            </div>
          )}
          {chosen && found.length > 0 && (
            <SelectionBar
              shown={found}
              chosen={chosen}
              onChange={setChosen}
              onDone={() => setChosen(null)}
            />
          )}
          <Loaded
            query={query}
            loading={t("devices.loading")}
            failed={t("failure.devices")}
            skeleton={<ListSkeleton grouped={!sort} />}
          >
            {(nodes) =>
              nodes.length === 0 ? (
                <Empty
                  title={t("devices.empty")}
                  action={
                    can("devices") && (
                      <Button onClick={() => setAdding("1")}>
                        <Plus />
                        {t("devices.addFirst")}
                      </Button>
                    )
                  }
                >
                  {t("devices.emptyText")}
                </Empty>
              ) : found.length === 0 ? (
                <NoMatch
                  nodes={nodes}
                  search={deferred}
                  filter={filter}
                  onReset={() => {
                    setSearch("");
                    setFilter({});
                  }}
                />
              ) : sort ? (
                <ul>
                  <LazyRows rows={flat} height={ROW}>
                    {(node) => (
                      <li key={node.id} className="lazy-row -mx-3">
                        <NodeRow
                          node={node}
                          sort={sort}
                          active={node.id === selectedId}
                          seen={seen(node)}
                          onSelect={select}
                          {...picking(node)}
                        />
                      </li>
                    )}
                  </LazyRows>
                </ul>
              ) : (
                <div className="space-y-6">
                  <LazyGroups
                    groups={groups}
                    sizeOf={(group) => group.nodes.length}
                    heading={2}
                    gap={1.5}
                    row={ROW}
                  >
                    {(group, list) => (
                      <section key={group.id} aria-label={group.title}>
                        <h2 className={HEADING}>
                          <Avatar
                            name={group.title}
                            kind={group.kind}
                            src={avatars.get(group.id)}
                          />
                          <span
                            className="min-w-0 truncate"
                            title={group.title}
                          >
                            {group.title}
                          </span>
                        </h2>
                        <ul>
                          <LazyRows rows={group.nodes} {...list}>
                            {(node) => (
                              <li key={node.id} className="lazy-row -mx-3">
                                <NodeRow
                                  node={node}
                                  active={node.id === selectedId}
                                  seen={seen(node)}
                                  onSelect={select}
                                  {...picking(node)}
                                />
                              </li>
                            )}
                          </LazyRows>
                        </ul>
                      </section>
                    )}
                  </LazyGroups>
                </div>
              )
            }
          </Loaded>
          {unused > 0 && unfiltered && !chosen && (
            <p className="text-muted-foreground mt-8">
              {t.rich("devices.unused", {
                n: unused,
                link: (text) => (
                  <button
                    type="button"
                    className="text-foreground rounded underline underline-offset-3"
                    onClick={() => {
                      setFilter({ status: "unused" });
                      choose();
                    }}
                  >
                    {text}
                  </button>
                ),
              })}
            </p>
          )}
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

/** On phones the name needs the space; the details show the rest. */
const BADGE = "bg-foreground/8 max-sm:hidden";

/** Memoized so that with many devices only changed rows are rendered again. */
const NodeRow = memo(function NodeRow({
  node,
  sort,
  active,
  seen,
  onSelect,
  checked = false,
  onCheck,
}: {
  node: HsNode;
  /** Without groups, shows whose device it is and what the list is sorted by. */
  sort?: NodeSort;
  active: boolean;
  /** When the device was last online, if it is offline right now. */
  seen: string | null;
  onSelect: (id: string | null) => void;
  /** Only while several devices are being chosen. */
  checked?: boolean;
  onCheck?: (id: string) => void;
}) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      {...(onCheck
        ? { role: "checkbox", "aria-checked": checked }
        : { "aria-pressed": active })}
      onClick={() =>
        onCheck ? onCheck(node.id) : onSelect(active ? null : node.id)
      }
      className={cn(
        "flex h-11 w-full items-center gap-3.5 rounded-[9px] px-3 text-left",
        active || checked ? "bg-secondary" : "hover:bg-muted",
      )}
    >
      {onCheck && (
        <span
          aria-hidden
          className={cn(
            "ml-1 grid size-4 shrink-0 place-items-center rounded-[4px] border",
            checked
              ? "bg-primary border-primary text-primary-foreground"
              : "border-control bg-background",
          )}
        >
          {checked && <Check className="size-3.5" />}
        </span>
      )}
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
          title={node.name}
          className={cn(
            "min-w-0 truncate",
            !node.online && "text-muted-foreground",
          )}
        >
          {node.name}
        </span>
        {isExitNode(node) && (
          <Badge variant="secondary" className={BADGE}>
            {t("devices.exitNode")}
          </Badge>
        )}
        {(node.blocked ?? node.expired) && (
          <Badge variant="secondary" className="bg-foreground/8">
            {node.blocked ? t("block.blocked") : t("devices.signedOut")}
          </Badge>
        )}
        {node.updateAvailable && (
          <Badge variant="secondary" className={BADGE}>
            {t("devices.updateBadge")}
          </Badge>
        )}
      </span>
      {sort && (
        <span className="text-muted-foreground w-32 truncate max-md:hidden">
          {sort === "version"
            ? (node.clientVersion ?? t("devices.noVersion"))
            : node.tags.length
              ? node.tags.map(tagName).join(", ")
              : node.owner && personName(node.owner)}
        </span>
      )}
      <span
        className="text-muted-foreground w-28 truncate max-sm:hidden"
        title={node.addresses[0]}
      >
        {node.addresses[0] ?? t("devices.noAddress")}
      </span>
      {/* A minute can tick over between server and browser. */}
      <span
        suppressHydrationWarning
        className="text-muted-foreground w-28 shrink-0 truncate text-right max-sm:w-auto"
      >
        {seen}
      </span>
    </button>
  );
});

/**
 * Nothing left after searching or filtering. For some filters that is exactly
 * what one hopes for, and then it says so.
 */
function NoMatch({
  nodes,
  search,
  filter,
  onReset,
}: {
  nodes: HsNode[];
  search: string;
  filter: NodeFilter;
  onReset: () => void;
}) {
  const { t } = useI18n();
  const good = search ? null : goodNews(filter, nodes);
  return (
    <Empty
      done={good !== null}
      title={
        search
          ? t("devices.noMatch", { search })
          : good
            ? t(`devices.good.${good}`)
            : t("devices.noMatchFilter")
      }
      action={
        <Button variant="outline" onClick={onReset}>
          {t("devices.showAll")}
        </Button>
      }
    />
  );
}

const SKELETON = ["w-32", "w-24", "w-40", "w-28", "w-36"];

/** Same measures as a group with its rows. */
function ListSkeleton({ grouped }: { grouped: boolean }) {
  return (
    <div>
      {grouped && (
        <div className={HEADING}>
          <Skeleton className="size-7 rounded-full" />
          <Skeleton className="h-4 w-28" />
        </div>
      )}
      {SKELETON.map((width) => (
        <div key={width} className="flex h-11 items-center gap-3.5">
          <Skeleton className="ml-1 size-5" />
          <span className="flex-1">
            <Skeleton className={cn("h-3.5", width)} />
          </span>
          <Skeleton className="h-3.5 w-24 max-sm:hidden" />
          <span className="w-28 max-sm:hidden" />
        </div>
      ))}
    </div>
  );
}
