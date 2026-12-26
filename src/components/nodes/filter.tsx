"use client";

import { ArrowDownWideNarrow, ListFilter, X } from "lucide-react";
import { useCallback, useMemo } from "react";
import { useSearchParams } from "next/navigation";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "~/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "~/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import type { HsNode } from "~/lib/headscale-types";
import {
  personName,
  ROUTE_KINDS,
  SORTS,
  STATUSES,
  tagName,
  type NodeFilter,
  type NodeSort,
} from "~/lib/nodes";
import { FormRow } from "../app/form-dialog";

const FIELDS = ["person", "tag", "status", "routes"] as const;
type Field = (typeof FIELDS)[number];

/** The filter is kept in the address bar so that it can be linked to. */
export function useNodeFilter() {
  const params = useSearchParams();
  const filter = useMemo(
    (): NodeFilter =>
      Object.fromEntries(FIELDS.map((field) => [field, params.get(field)])),
    [params],
  );
  const set = useCallback((next: NodeFilter) => {
    const url = new URL(window.location.href);
    for (const field of FIELDS)
      if (next[field]) url.searchParams.set(field, next[field]);
      else url.searchParams.delete(field);
    window.history.replaceState(null, "", url);
  }, []);
  return [filter, set] as const;
}

/** What can be chosen per field: only what occurs among the devices. */
function useChoices(nodes: HsNode[]) {
  const { t, byName } = useI18n();
  return useMemo((): Record<
    Field,
    { label: string; options: [string, string][] }
  > => {
    const owners = new Map(
      nodes.flatMap((n) =>
        n.owner && !n.tags.length
          ? [[n.owner.id, personName(n.owner)] as const]
          : [],
      ),
    );
    const tags = new Set(nodes.flatMap((n) => n.tags));
    const sorted = (list: [string, string][]) =>
      list.sort((a, b) => byName(a[1], b[1]));
    return {
      person: {
        label: t("devices.filterPerson"),
        options: sorted([...owners]),
      },
      tag: {
        label: t("common.tag"),
        options: sorted([...tags].map((tag) => [tag, tagName(tag)])),
      },
      status: {
        label: t("devices.filterStatus"),
        options: STATUSES.filter(
          (s) => s !== "blocked" || nodes.some((n) => n.blocked),
        ).map((s) => [s, t(`devices.statuses.${s}`)]),
      },
      routes: {
        label: t("devices.filterRoutes"),
        options: ROUTE_KINDS.map((r) => [r, t(`devices.routeKinds.${r}`)]),
      },
    };
  }, [nodes, t, byName]);
}

type Props = {
  nodes: HsNode[];
  filter: NodeFilter;
  onChange: (next: NodeFilter) => void;
};
const ANY = "-";

export function FilterButton({ nodes, filter, onChange }: Props) {
  const { t } = useI18n();
  const choices = useChoices(nodes);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" aria-label={t("devices.filterButton")}>
          <ListFilter />
          <span className="max-sm:hidden">{t("devices.filterButton")}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-4 p-4">
        {FIELDS.map(
          (field) =>
            choices[field].options.length > 0 && (
              <FormRow
                key={field}
                label={choices[field].label}
                htmlFor={`filter-${field}`}
              >
                <Select
                  value={filter[field] ?? ANY}
                  onValueChange={(value) =>
                    onChange({
                      ...filter,
                      [field]: value === ANY ? null : value,
                    })
                  }
                >
                  <SelectTrigger id={`filter-${field}`} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ANY}>{t("devices.any")}</SelectItem>
                    {choices[field].options.map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormRow>
            ),
        )}
      </PopoverContent>
    </Popover>
  );
}

/** Active filters as chips, so that nobody wonders where devices went. */
export function ActiveFilters({ nodes, filter, onChange }: Props) {
  const { t } = useI18n();
  const choices = useChoices(nodes);
  const active = FIELDS.filter((field) => filter[field]);
  if (!active.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {active.map((field) => {
        const value = filter[field]!;
        const label =
          choices[field].options.find(([id]) => id === value)?.[1] ?? value;
        return (
          <Button
            key={field}
            variant="secondary"
            size="sm"
            aria-label={t("common.removeItem", {
              name: `${choices[field].label}: ${label}`,
            })}
            onClick={() => onChange({ ...filter, [field]: null })}
          >
            {label}
            <X />
          </Button>
        );
      })}
    </div>
  );
}

export function SortButton({
  value,
  onChange,
}: {
  value: NodeSort | null;
  onChange: (next: string | null) => void;
}) {
  const { t } = useI18n();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" aria-label={t("devices.sort")}>
          <ArrowDownWideNarrow />
          <span className="max-sm:hidden">
            {value ? t(`devices.sorts.${value}`) : t("devices.sort")}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <DropdownMenuRadioGroup
          value={value ?? ANY}
          onValueChange={(next) => onChange(next === ANY ? null : next)}
        >
          <DropdownMenuRadioItem value={ANY}>
            {t("devices.sortGroups")}
          </DropdownMenuRadioItem>
          {SORTS.map((sort) => (
            <DropdownMenuRadioItem key={sort} value={sort}>
              {t(`devices.sorts.${sort}`)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
