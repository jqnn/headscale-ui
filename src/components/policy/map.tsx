"use client";

import { Globe, Network as NetworkIcon, Plus } from "lucide-react";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";

import { useI18n } from "~/i18n";
import { capital } from "~/lib/format";
import { Button } from "~/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Skeleton } from "~/components/ui/skeleton";
import { useParam } from "~/hooks/use-param";

import { portsText, visitorsOf, visitorsText } from "~/lib/policy/describe";
import { reachFrom, targetName, type Target } from "~/lib/policy/evaluate";
import { layoutMap, type Spot } from "~/lib/policy/layout";
import { cn } from "~/lib/utils";
import { colorOf } from "../app/avatar";
import { Loaded } from "../app/loaded";
import { Empty } from "../app/page";
import { Line } from "../app/skeletons";
import { useCan } from "../app/viewer";
import { NodeIcon } from "../nodes/node-icon";
import { useNetworkQuery, usePolicy, type Network } from "./use-policy";

/** Slightly curved line, so that connections do not cover each other. */
function curve(a: Spot, b: Spot): string {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const length = Math.hypot(dx, dy) || 1;
  const bend = Math.min(48, length * 0.12);
  const mx = (a.x + b.x) / 2 + (dy / length) * bend;
  const my = (a.y + b.y) / 2 - (dx / length) * bend;
  return `M${a.x},${a.y} Q${mx},${my} ${b.x},${b.y}`;
}

export function AccessMap() {
  const { t } = useI18n();
  const can = useCan();
  return (
    <Loaded
      query={useNetworkQuery()}
      loading={t("network.loading")}
      failed={t("failure.network")}
      skeleton={<MapSkeleton />}
    >
      {(net) =>
        net.nodes.length ? (
          <MapView net={net} />
        ) : (
          <Empty
            title={t("devices.empty")}
            action={
              can("devices") && (
                <Button asChild>
                  <Link href="/devices?new=1">
                    <Plus />
                    {t("devices.addFirst")}
                  </Link>
                </Button>
              )
            }
          >
            {t("map.emptyText")}
          </Empty>
        )
      }
    </Loaded>
  );
}

function MapSkeleton() {
  return (
    <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="flex h-[27.5rem] flex-wrap content-center items-center justify-around gap-6 max-lg:order-2">
        <Skeleton className="size-44 rounded-full" />
        <Skeleton className="size-56 rounded-full" />
        <Skeleton className="size-36 rounded-full" />
      </div>
      <div>
        <Skeleton className="h-9.5 w-full rounded-[9px]" />
        <p className="mt-3 max-lg:hidden">
          <Line className="w-full" />
          <Line className="w-3/5" />
        </p>
      </div>
    </div>
  );
}

function MapView({ net }: { net: Network }) {
  const i18n = useI18n();
  const { t } = i18n;
  const { policy } = usePolicy();
  const [selectedId, select] = useParam("device");
  const [width, setWidth] = useState(0);
  const box = useCallback((element: HTMLDivElement) => {
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry!.contentRect.width),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // The list reloads every few seconds. The layout is only recalculated when
  // the structure has really changed.
  const shape = JSON.stringify(
    net.nodes.map((n) => [n.id, n.name, n.tags, n.owner?.id, n.enabledRoutes]),
  );
  const layout = useMemo(
    () => (width ? layoutMap(net.nodes, width, 440, i18n) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shape, width, i18n],
  );
  const online = new Set(net.nodes.filter((n) => n.online).map((n) => n.id));

  const selected = net.nodes.find((n) => n.id === selectedId);
  const targets = useMemo(
    () => (selected ? reachFrom(policy, net, selected.id) : []),
    [policy, net, selected],
  );

  const reached = new Set(
    targets.flatMap((t) => (t.kind === "node" ? [t.node.id] : [])),
  );
  const ends = new Set(
    targets.flatMap((t) => (t.kind === "node" ? [] : [endId(t)])),
  );
  const spot = (id: string) => layout?.nodes.find((n) => n.node.id === id);
  const from = selected && spot(selected.id);
  const crowded = (layout?.slot ?? 0) < 56;
  /**
   * Diameter of a device; on small screens everything moves closer together.
   */
  const dot = Math.min(44, Math.max(24, (layout?.slot ?? 88) * 0.5));

  return (
    <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr] lg:gap-y-0">
      <div ref={box} className="min-w-0 max-lg:order-2 lg:row-span-2">
        {layout && (
          <div
            className="relative"
            style={{ height: layout.height }}
            onClick={(e) => e.target === e.currentTarget && select(null)}
          >
            <svg
              aria-hidden
              className="pointer-events-none absolute inset-0 overflow-visible"
              width={width}
              height={layout.height}
            >
              {layout.groups.map((g) => {
                const lit =
                  !selected ||
                  layout.nodes.some(
                    (n) =>
                      n.group === g.title &&
                      (n.node.id === selected.id || reached.has(n.node.id)),
                  );
                return (
                  <circle
                    key={g.id}
                    cx={g.x}
                    cy={g.y}
                    r={g.r}
                    className={cn(
                      "fill-muted stroke-border transition-opacity duration-200",
                      !lit && "opacity-50",
                    )}
                  />
                );
              })}
              {layout.edges.flatMap((end) =>
                end.via.map((via) => {
                  const start = spot(via.id);
                  if (!start) return null;
                  const active = !selected || ends.has(end.id);
                  return (
                    <path
                      key={`${end.id}/${via.id}`}
                      d={curve(start, end)}
                      fill="none"
                      strokeWidth={1.75}
                      strokeDasharray="2 6"
                      strokeLinecap="round"
                      className={cn(
                        "transition-opacity duration-200",
                        selected ? "stroke-primary" : "stroke-control",
                        !active && "opacity-0",
                      )}
                    />
                  );
                }),
              )}
              {from &&
                [...reached].map((id) => {
                  const to = spot(id);
                  return (
                    to && (
                      <path
                        key={id}
                        d={curve(from, to)}
                        fill="none"
                        strokeWidth={1.75}
                        className="stroke-primary animate-in fade-in duration-200"
                      />
                    )
                  );
                })}
            </svg>

            {layout.groups.map((g) => (
              <span
                key={g.id}
                aria-hidden
                className="text-muted-foreground bg-background pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 truncate rounded-md px-2 text-sm font-semibold"
                style={{ left: g.x, top: g.y - g.r, maxWidth: 2 * g.r + 16 }}
              >
                {g.title}
              </span>
            ))}

            {layout.nodes.map(({ node, x, y, group, kind }) => {
              const active = node.id === selected?.id;
              const lit = !selected || active || reached.has(node.id);
              return (
                <button
                  key={node.id}
                  type="button"
                  aria-pressed={active}
                  title={node.name}
                  onClick={() => select(active ? null : node.id)}
                  className={cn(
                    "group absolute flex -translate-x-1/2 flex-col items-center gap-1 rounded-lg transition-opacity duration-200 outline-none",
                    !lit && "opacity-35",
                  )}
                  style={{ left: x, top: y - dot / 2, width: layout.slot - 4 }}
                >
                  <span
                    className={cn(
                      "grid place-items-center rounded-full",
                      "group-focus-visible:ring-ring group-focus-visible:ring-3",
                      online.has(node.id)
                        ? kind === "person"
                          ? colorOf(group)
                          : "bg-foreground/85 text-background"
                        : "border-control text-muted-foreground bg-background border-2 border-dashed",
                      active &&
                        "ring-primary ring-offset-background ring-2 ring-offset-3",
                    )}
                    style={{ width: dot, height: dot }}
                  >
                    <NodeIcon node={node} />
                  </span>
                  {(!crowded || active) && (
                    <span
                      className={cn(
                        "bg-background/80 rounded px-1 text-xs font-medium",
                        crowded
                          ? "relative z-10 whitespace-nowrap"
                          : "line-clamp-2 w-max max-w-[calc(100%+1.5rem)] leading-tight wrap-anywhere",
                      )}
                    >
                      {node.name}
                    </span>
                  )}
                </button>
              );
            })}

            {layout.edges.map((end) => (
              <div
                key={end.id}
                className={cn(
                  "absolute flex -translate-x-1/2 flex-col items-center gap-1 text-center transition-opacity duration-200",
                  selected && !ends.has(end.id) && "opacity-35",
                )}
                style={{ left: end.x, top: end.y - 22, width: layout.edgeSlot }}
              >
                <span className="bg-background border-input grid size-11 place-items-center rounded-xl border">
                  {end.id === "internet" ? (
                    <Globe className="size-[1.125rem]" />
                  ) : (
                    <NetworkIcon className="size-[1.125rem]" />
                  )}
                </span>
                <span
                  className="line-clamp-2 text-xs font-medium wrap-anywhere"
                  title={end.label}
                >
                  {end.label}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="max-lg:order-1 lg:col-start-2">
        <Select value={selected?.id ?? ""} onValueChange={select}>
          <SelectTrigger aria-label={t("map.device")} className="w-full">
            <SelectValue placeholder={t("map.chooseDevice")} />
          </SelectTrigger>
          <SelectContent>
            {net.nodes.map((n) => (
              <SelectItem key={n.id} value={n.id}>
                {n.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="max-lg:order-3 lg:col-start-2">
        {selected ? (
          <Reach
            key={selected.id}
            name={selected.name}
            targets={targets}
            visitors={visitorsText(
              visitorsOf(policy, net, selected.id, i18n),
              i18n,
            )}
            blocked={net.nodes
              .filter((n) => n.id !== selected.id && !reached.has(n.id))
              .map((n) => n.name)}
            onSelect={select}
          >
            <Button asChild variant="outline">
              <Link href={`/devices?device=${selected.id}`}>
                {t("map.manage")}
              </Link>
            </Button>
          </Reach>
        ) : (
          <p className="text-muted-foreground lg:mt-3">{t("map.hint")}</p>
        )}
      </div>
    </div>
  );
}

const endId = (t: Exclude<Target, { kind: "node" }>) =>
  t.kind === "internet" ? "internet" : t.route;

function Reach({
  name,
  targets,
  visitors,
  blocked,
  onSelect,
  children,
}: {
  name: string;
  targets: Target[];
  visitors: string;
  blocked: string[];
  onSelect: (id: string) => void;
  children: React.ReactNode;
}) {
  const i18n = useI18n();
  const { t, listing } = i18n;
  const more = blocked.length - 6;
  return (
    <div className="space-y-5 lg:mt-5">
      <section>
        <h2 className="font-semibold wrap-anywhere">
          {t("map.reaches", { name })}
        </h2>
        {targets.length === 0 && (
          <p className="text-muted-foreground">{t("map.nothing")}</p>
        )}
        <ul className="mt-1 divide-y">
          {targets.map((target) => {
            const content = (
              <>
                {target.kind === "node" ? (
                  <NodeIcon node={target.node} />
                ) : target.kind === "internet" ? (
                  <Globe className="size-[1.125rem]" />
                ) : (
                  <NetworkIcon className="size-[1.125rem]" />
                )}
                <span className="min-w-0 flex-1">
                  <span
                    className="block truncate font-medium"
                    title={targetName(target)}
                  >
                    {targetName(target)}
                  </span>
                  <span className="text-muted-foreground block text-sm">
                    {capital(portsText(target.ports, i18n))}
                    {target.kind !== "node" &&
                      ` ${t("map.via", { names: listing(target.via.map((v) => v.name)) })}`}
                  </span>
                </span>
              </>
            );
            const style = "flex w-full items-center gap-3 py-2.5 text-left";
            return (
              <li key={targetName(target) + target.kind}>
                {target.kind === "node" ? (
                  <button
                    type="button"
                    className={cn(style, "hover:text-primary rounded-md")}
                    onClick={() => onSelect(target.node.id)}
                  >
                    {content}
                  </button>
                ) : (
                  <div className={style}>{content}</div>
                )}
              </li>
            );
          })}
        </ul>
        {blocked.length > 0 && targets.length > 0 && (
          <p className="text-muted-foreground mt-2 text-sm">
            {t("map.blocked", {
              names: blocked.slice(0, 6).join(", "),
              more: Math.max(0, more),
            })}
          </p>
        )}
      </section>
      <section>
        <h2 className="font-semibold">{t("map.visitors")}</h2>
        <p className="text-muted-foreground">{visitors}</p>
      </section>
      {children}
    </div>
  );
}
