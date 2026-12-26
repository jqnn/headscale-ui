"use client";

import { Download, Search } from "lucide-react";
import { useDeferredValue, useLayoutEffect, useRef, useState } from "react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Skeleton } from "~/components/ui/skeleton";
import { isProblem, type LogLine } from "~/lib/log-lines";
import { cn } from "~/lib/utils";
import { api } from "~/trpc/react";
import { CopyButton } from "../app/copy-button";
import { Loaded } from "../app/loaded";
import { Empty, Page, PageHeader } from "../app/page";
import { BACK } from "./section-page";

const REFRESH = 5000;

const plainText = (lines: LogLine[]) =>
  lines
    .map(({ time, level, text }) =>
      [time, level?.toUpperCase(), text].filter(Boolean).join(" "),
    )
    .join("\n");

function save(text: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  link.download = "headscale.log";
  link.click();
  URL.revokeObjectURL(link.href);
}

/** What Headscale has written lately, new lines at the bottom. */
export function LogPage() {
  const { t } = useI18n();
  const query = api.status.log.useQuery(undefined, {
    refetchInterval: REFRESH,
  });
  const [search, setSearch] = useState("");
  const [problems, setProblems] = useState(false);
  const wanted = useDeferredValue(search.trim().toLowerCase());
  const lines = (query.data ?? []).filter(
    (line) =>
      (!problems || isProblem(line)) &&
      (!wanted || line.text.toLowerCase().includes(wanted)),
  );
  const text = plainText(lines);
  return (
    <Page wide>
      <PageHeader
        back={BACK}
        title={t("nav.log")}
        description={t("log.text")}
        actions={
          lines.length > 0 && (
            <>
              <CopyButton
                text={text}
                label={t("log.copy")}
                size="icon"
                variant="outline"
              />
              <Button variant="outline" onClick={() => save(text)}>
                <Download />
                {t("log.download")}
              </Button>
            </>
          )
        }
      />
      <Loaded
        query={query}
        loading={t("log.loading")}
        failed={t("log.failed")}
        skeleton={<Skeleton className="block h-96 rounded-xl" />}
      >
        {(all) =>
          all === null ? (
            <Empty title={t("log.unknown")}>{t("log.unknownText")}</Empty>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap gap-2">
                <div className="relative min-w-0 flex-1 basis-56">
                  <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
                  <Input
                    type="search"
                    aria-label={t("log.search")}
                    placeholder={t("log.search")}
                    className="pl-9"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <Select
                  value={problems ? "problems" : "all"}
                  onValueChange={(value) => setProblems(value === "problems")}
                >
                  <SelectTrigger aria-label={t("log.show")} className="w-56">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("log.all")}</SelectItem>
                    <SelectItem value="problems">
                      {t("log.problems")}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {lines.length ? (
                <Lines lines={lines} />
              ) : (
                <Empty
                  done={problems && !wanted}
                  title={
                    wanted
                      ? t("common.nothingFor", { search: search.trim() })
                      : problems
                        ? t("log.noProblems")
                        : t("log.empty")
                  }
                />
              )}
            </>
          )
        }
      </Loaded>
    </Page>
  );
}

function Lines({ lines }: { lines: LogLine[] }) {
  const { moment } = useI18n();
  const box = useRef<HTMLDivElement>(null);
  /** Whoever scrolls up to read something should not lose their place. */
  const atEnd = useRef(true);
  useLayoutEffect(() => {
    if (atEnd.current && box.current)
      box.current.scrollTop = box.current.scrollHeight;
  }, [lines]);
  return (
    <div
      ref={box}
      tabIndex={0}
      onScroll={({ currentTarget: el }) => {
        atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
      }}
      className="bg-muted max-h-[65vh] overflow-auto rounded-xl py-3 font-mono text-[0.8125rem] leading-relaxed"
    >
      {lines.map(({ time, level, text }, i) => (
        <div
          key={i}
          className={cn(
            "flex flex-wrap gap-x-4 px-4 py-px sm:flex-nowrap",
            level === "error" && "bg-destructive/12",
            level === "warn" && "bg-warning/12",
          )}
        >
          {time && (
            <span className="text-muted-foreground shrink-0 tabular-nums">
              {moment(time)}
            </span>
          )}
          <span className="min-w-0 wrap-anywhere whitespace-pre-wrap">
            {level === "error" || level === "warn" ? (
              <span className="font-semibold">{level.toUpperCase()} </span>
            ) : null}
            {text}
          </span>
        </div>
      ))}
    </div>
  );
}
