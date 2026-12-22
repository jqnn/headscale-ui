"use client";

import {
  ArrowDown,
  ArrowUp,
  CaseSensitive,
  Search,
  WrapText,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Toggle } from "~/components/ui/toggle";
import { findAll, replaceAt } from "~/lib/find";
import { cn } from "~/lib/utils";

/** This many matches are highlighted; counting and replacing cover all. */
const MARKED = 1000;

/** Text field with line numbers and search. Grows with its content. */
export function CodeEditor({
  label,
  value,
  onChange,
  readOnly,
  placeholder,
  errorLine,
  format,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  readOnly?: boolean;
  placeholder?: string;
  errorLine?: number;
  /** Brings the text into a uniform shape; without it the button is missing. */
  format?: ((text: string) => string) | false;
}) {
  const { t } = useI18n();
  const field = useRef<HTMLTextAreaElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [exact, setExact] = useState(false);
  const [current, setCurrent] = useState(0);
  const lines = Math.max((value || (placeholder ?? "")).split("\n").length, 12);
  const places = useMemo(
    () => (searching ? findAll(value, query, exact) : []),
    [searching, value, query, exact],
  );
  const at = Math.min(current, Math.max(places.length - 1, 0));

  /**
   * Writes as if typed by hand, so that Ctrl+Z also undoes replacements.
   */
  const write = (from: number, to: number, text: string) => {
    const element = field.current;
    if (!element || readOnly) return;
    const back = document.activeElement;
    element.focus({ preventScroll: true });
    element.setSelectionRange(from, to);
    const done = text
      ? document.execCommand("insertText", false, text)
      : document.execCommand("delete");
    if (!done) onChange(value.slice(0, from) + text + value.slice(to));
    if (back instanceof HTMLElement) back.focus({ preventScroll: true });
  };

  const open = () => {
    const { selectionStart: from = 0, selectionEnd: to = 0 } =
      field.current ?? {};
    const selected = value.slice(from, to);
    if (selected && !selected.includes("\n")) setQuery(selected);
    setCurrent(0);
    setSearching(true);
    // If the bar is already open, autoFocus does not trigger again.
    searchField.current?.select();
  };
  const close = () => {
    setSearching(false);
    field.current?.focus({ preventScroll: true });
    const place = places[at];
    if (place !== undefined)
      field.current?.setSelectionRange(place, place + query.length);
  };

  return (
    <div
      className="focus-within:border-ring focus-within:ring-ring/50 bg-muted overflow-hidden rounded-xl border focus-within:ring-3"
      onKeyDown={(e) => {
        if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
        if (e.key.toLowerCase() !== "f") return;
        e.preventDefault();
        open();
      }}
    >
      <div className="flex flex-wrap items-center gap-1 border-b px-2 py-1.5">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={searching}
          onClick={() => (searching ? close() : open())}
        >
          <Search />
          {t(readOnly ? "common.search" : "editor.find")}
        </Button>
        {format && !readOnly && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              const next = format(value);
              if (next !== value) write(0, value.length, next);
            }}
          >
            <WrapText />
            {t("editor.format")}
          </Button>
        )}
      </div>
      {searching && (
        <FindBar
          field={searchField}
          query={query}
          onQuery={(next) => {
            setQuery(next);
            setCurrent(0);
          }}
          exact={exact}
          onExact={setExact}
          at={at}
          count={places.length}
          onStep={(step) =>
            setCurrent((at + step + places.length) % (places.length || 1))
          }
          onReplace={
            readOnly
              ? undefined
              : (text) => {
                  const place = places[at];
                  if (place === undefined) return;
                  write(place, place + query.length, text);
                  // If the new text contains the old one, we would otherwise stay put.
                  if (findAll(text, query, exact).length)
                    setCurrent((at + 1) % places.length);
                }
          }
          onReplaceAll={(text) =>
            write(0, value.length, replaceAt(value, places, query.length, text))
          }
          onClose={close}
        />
      )}
      <div className="max-h-[65vh] overflow-auto font-mono text-[0.8125rem] leading-6">
        {/* A layer of its own: otherwise the maximum height squeezes the field, and it scrolls without line numbers. */}
        <div className="flex min-w-full">
          <ol
            aria-hidden
            className="text-muted-foreground bg-muted sticky left-0 z-10 shrink-0 py-3 pr-3 pl-4 text-right select-none"
          >
            {Array.from({ length: lines }, (_, i) => (
              <li
                key={i}
                className={cn(
                  errorLine === i + 1 && "text-destructive font-medium",
                )}
              >
                {i + 1}
              </li>
            ))}
          </ol>
          <div className="relative min-w-0 flex-1">
            {places.length > 0 && (
              <Marks
                text={value}
                places={places}
                length={query.length}
                at={at}
              />
            )}
            <textarea
              ref={field}
              aria-label={label}
              aria-invalid={errorLine !== undefined}
              value={value}
              readOnly={readOnly}
              placeholder={placeholder}
              spellCheck={false}
              autoCapitalize="none"
              autoComplete="off"
              wrap="off"
              rows={lines}
              className="placeholder:text-muted-foreground relative field-sizing-content w-full resize-none overflow-hidden bg-transparent py-3 pr-4 outline-none"
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={(e) => {
                // Tab indents. Escape releases the focus, otherwise you would be stuck.
                if (e.key === "Escape") return field.current?.blur();
                if (e.key !== "Tab" || e.shiftKey || readOnly) return;
                e.preventDefault();
                document.execCommand("insertText", false, "  ");
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

/** Sits exactly beneath the text field, which cannot highlight anything itself. */
function Marks({
  text,
  places,
  length,
  at,
}: {
  text: string;
  places: number[];
  length: number;
  at: number;
}) {
  const active = useRef<HTMLElement>(null);
  const place = places[at];
  useEffect(() => {
    active.current?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [place]);
  // With very many, only those around the current match.
  const first = Math.max(0, at - MARKED / 2);
  const shown = places.slice(first, first + MARKED);
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 py-3 pr-4 whitespace-pre text-transparent"
    >
      {shown.map((from, i) => {
        const before = i ? shown[i - 1]! + length : 0;
        return (
          <span key={from}>
            {text.slice(before, from)}
            <mark
              ref={from === place ? active : undefined}
              className={cn(
                "scroll-m-16 rounded-[3px] text-transparent",
                from === place ? "bg-warning/60" : "bg-warning/25",
              )}
            >
              {text.slice(from, from + length)}
            </mark>
          </span>
        );
      })}
    </div>
  );
}

function FindBar({
  field,
  query,
  onQuery,
  exact,
  onExact,
  at,
  count,
  onStep,
  onReplace,
  onReplaceAll,
  onClose,
}: {
  field: React.RefObject<HTMLInputElement | null>;
  query: string;
  onQuery: (next: string) => void;
  exact: boolean;
  onExact: (next: boolean) => void;
  at: number;
  count: number;
  onStep: (step: 1 | -1) => void;
  onReplace?: (text: string) => void;
  onReplaceAll: (text: string) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const [replacement, setReplacement] = useState("");
  return (
    <div
      role="search"
      className="flex flex-wrap items-center gap-2 border-b px-3 py-2"
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        onClose();
      }}
    >
      <div className="flex min-w-0 flex-1 basis-72 items-center gap-1">
        <Input
          ref={field}
          autoFocus
          aria-label={t("common.search")}
          placeholder={t("common.search")}
          className="h-8 min-w-0 flex-1"
          spellCheck={false}
          autoCapitalize="none"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            onStep(e.shiftKey ? -1 : 1);
          }}
        />
        <Toggle
          size="sm"
          aria-label={t("editor.caseSensitive")}
          title={t("editor.caseSensitive")}
          pressed={exact}
          onPressedChange={onExact}
        >
          <CaseSensitive />
        </Toggle>
        <span
          role="status"
          className="text-muted-foreground min-w-16 text-center text-sm tabular-nums"
        >
          {query &&
            (count
              ? t("editor.matches", { at: at + 1, n: count })
              : t("editor.noMatch"))}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t("editor.previous")}
          disabled={!count}
          onClick={() => onStep(-1)}
        >
          <ArrowUp />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={t("editor.next")}
          disabled={!count}
          onClick={() => onStep(1)}
        >
          <ArrowDown />
        </Button>
      </div>
      {onReplace && (
        <div className="flex min-w-0 flex-1 basis-72 items-center gap-1">
          <Input
            aria-label={t("editor.replaceWith")}
            placeholder={t("editor.replaceWith")}
            className="h-8 min-w-0 flex-1"
            spellCheck={false}
            autoCapitalize="none"
            value={replacement}
            onChange={(e) => setReplacement(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              onReplace(replacement);
            }}
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!count}
            onClick={() => onReplace(replacement)}
          >
            {t("common.replace")}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!count}
            onClick={() => onReplaceAll(replacement)}
          >
            {t("editor.replaceAll")}
          </Button>
        </div>
      )}
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={t("common.close")}
        onClick={onClose}
      >
        <X />
      </Button>
    </div>
  );
}
