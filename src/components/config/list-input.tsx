"use client";

import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { useId, useState } from "react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { checkItem } from "~/lib/config/document";
import { FieldError } from "../app/failure";

const swap = (list: string[], a: number, b: number) =>
  list.map((entry, i) => (i === a ? list[b]! : i === b ? list[a]! : entry));

/** List with an input field. Pasting several values at once works too. */
export function ListInput({
  value,
  onChange,
  item,
  placeholder,
  disabled,
  label,
  describe,
  sortable,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  item?: string;
  placeholder?: string;
  disabled?: boolean;
  label: string;
  /** Addition after an entry, e.g. the name of the DNS provider. */
  describe?: (entry: string) => string | undefined;
  /** The order matters and can be changed. */
  sortable?: boolean;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const errorId = useId();

  const add = () => {
    const entries = text.split(/[\s,;]+/).filter(Boolean);
    if (!entries.length) return;
    const problem = entries.map((e) => checkItem(item, e, i18n)).find(Boolean);
    if (problem) return setError(problem);
    onChange([...new Set([...value, ...entries])]);
    setText("");
    setError(null);
  };

  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <ul className="divide-y border-y">
          {value.map((entry, index) => (
            <li key={entry} className="flex min-h-11 items-center gap-3">
              <span className="min-w-0 flex-1 wrap-anywhere">{entry}</span>
              {describe?.(entry) && (
                <span className="text-muted-foreground">{describe(entry)}</span>
              )}
              {!disabled && sortable && value.length > 1 && (
                <span className="flex">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t("config.moveUp", { name: entry })}
                    disabled={index === 0}
                    onClick={() => onChange(swap(value, index, index - 1))}
                  >
                    <ArrowUp />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t("config.moveDown", { name: entry })}
                    disabled={index === value.length - 1}
                    onClick={() => onChange(swap(value, index, index + 1))}
                  >
                    <ArrowDown />
                  </Button>
                </span>
              )}
              {!disabled && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("common.removeItem", { name: entry })}
                  onClick={() => onChange(value.filter((v) => v !== entry))}
                >
                  <X />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!disabled && (
        <div className="flex gap-2">
          <Input
            aria-label={t("config.addTo", { label })}
            aria-invalid={error !== null}
            aria-describedby={error ? errorId : undefined}
            value={text}
            placeholder={placeholder}
            onChange={(e) => {
              setText(e.target.value);
              setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              add();
            }}
            onBlur={add}
          />
          <Button type="button" variant="outline" onClick={add}>
            <Plus />
            {t("common.add")}
          </Button>
        </div>
      )}
      {error && <FieldError id={errorId}>{error}</FieldError>}
      {disabled && value.length === 0 && (
        <p className="text-muted-foreground">{t("config.noEntries")}</p>
      )}
    </div>
  );
}

/** Mapping of names to text, for additional parameters. */
export function MapInput({
  value,
  onChange,
  disabled,
  label,
}: {
  value: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  disabled?: boolean;
  label: string;
}) {
  const { t } = useI18n();
  const [key, setKey] = useState("");
  const [text, setText] = useState("");
  const add = () => {
    if (!key.trim() || !text.trim()) return;
    onChange({ ...value, [key.trim()]: text.trim() });
    setKey("");
    setText("");
  };
  return (
    <div className="space-y-2">
      {Object.keys(value).length > 0 && (
        <ul className="divide-y border-y">
          {Object.entries(value).map(([name, entry]) => (
            <li key={name} className="flex min-h-11 items-center gap-3">
              <span className="w-2/5 wrap-anywhere">{name}</span>
              <span className="text-muted-foreground min-w-0 flex-1 wrap-anywhere">
                {typeof entry === "string" ? entry : JSON.stringify(entry)}
              </span>
              {!disabled && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("common.removeItem", { name })}
                  onClick={() =>
                    onChange(
                      Object.fromEntries(
                        Object.entries(value).filter(([k]) => k !== name),
                      ),
                    )
                  }
                >
                  <X />
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!disabled && (
        <div className="flex gap-2">
          <Input
            aria-label={t("config.mapName", { label })}
            placeholder={t("common.name")}
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
          <Input
            aria-label={t("config.mapValue", { label })}
            placeholder={t("config.value")}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              add();
            }}
          />
          <Button type="button" variant="outline" onClick={add}>
            <Plus />
            {t("common.add")}
          </Button>
        </div>
      )}
    </div>
  );
}
