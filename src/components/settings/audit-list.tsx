"use client";

import { Download, Search } from "lucide-react";
import { useDeferredValue, useEffect, useState } from "react";

import { useI18n } from "~/i18n";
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
import { AREAS, isArea, type Area } from "~/lib/audit-text";
import { basePath } from "~/lib/base-path";
import { api } from "~/trpc/react";
import { Loaded } from "../app/loaded";
import { Empty } from "../app/page";
import { RowsSkeleton } from "../app/skeletons";

const ALL = "-";
/** Nobody wants an answer for every single letter. */
const PAUSE = 250;

export function AuditList() {
  const { t, dateTime } = useI18n();
  const [typed, setTyped] = useState("");
  const [search, setSearch] = useState("");
  const [area, setArea] = useState<Area | undefined>();
  useEffect(() => {
    const timer = setTimeout(() => setSearch(typed.trim()), PAUSE);
    return () => clearTimeout(timer);
  }, [typed]);
  const filter = { search: search || undefined, area };
  const query = api.config.audit.useInfiniteQuery(filter, {
    getNextPageParam: (page) => page.next ?? undefined,
    // What was found stays until the next answer is there.
    placeholderData: (previous) => previous,
  });
  const events = query.data?.pages.flatMap((page) => page.events);
  const shown = useDeferredValue(events);
  const filtered = search !== "" || area !== undefined;
  const file = (format: string) =>
    `${basePath}/api/audit?${new URLSearchParams({
      format,
      ...(search && { search }),
      ...(area && { area }),
    }).toString()}`;

  return (
    <>
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-0 flex-1 basis-56">
          <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            type="search"
            aria-label={t("history.search")}
            placeholder={t("history.searchPlaceholder")}
            className="pl-9"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </div>
        <Select
          value={area ?? ALL}
          onValueChange={(value) => setArea(isArea(value) ? value : undefined)}
        >
          <SelectTrigger aria-label={t("history.area")} className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>{t("history.areas.all")}</SelectItem>
            {(Object.keys(AREAS) as Area[]).map((id) => (
              <SelectItem key={id} value={id}>
                {t(`history.areas.${id}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline">
              <Download />
              {t("history.export")}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem asChild>
              <a href={file("csv")} download>
                {t("history.csv")}
              </a>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <a href={file("json")} download>
                {t("history.json")}
              </a>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <Loaded
        query={{ ...query, data: shown }}
        loading={t("history.loading")}
        failed={t("failure.history")}
        skeleton={<RowsSkeleton action={null} className="py-2.5" />}
      >
        {(events) =>
          events.length > 0 ? (
            <>
              <ul className="divide-y border-y">
                {events.map((e) => (
                  <li key={e.id} className="flex flex-wrap gap-x-6 py-2.5">
                    <span className="min-w-0 flex-1 basis-72 wrap-anywhere">
                      <span className="font-medium">{e.name}</span> {e.text}
                    </span>
                    <span className="text-muted-foreground">
                      {dateTime(e.at)}
                    </span>
                  </li>
                ))}
              </ul>
              {query.hasNextPage && (
                <Button
                  variant="outline"
                  className="mt-4"
                  busy={query.isFetchingNextPage}
                  onClick={() => void query.fetchNextPage()}
                >
                  {t("history.more")}
                </Button>
              )}
            </>
          ) : filtered ? (
            <Empty
              title={t("history.noMatch")}
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setTyped("");
                    setSearch("");
                    setArea(undefined);
                  }}
                >
                  {t("devices.showAll")}
                </Button>
              }
            />
          ) : (
            <Empty title={t("history.noActions")}>
              {t("history.noActionsText")}
            </Empty>
          )
        }
      </Loaded>
    </>
  );
}
