"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "~/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "~/components/ui/collapsible";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Switch } from "~/components/ui/switch";
import {
  OPTION,
  optionsFor,
  type Option,
  type SectionId,
} from "~/lib/config/catalog";
import { HIDDEN } from "~/lib/config/document";
import { plain } from "~/lib/format";
import { cn } from "~/lib/utils";
import { Section } from "../app/page";
import { useDraft } from "./draft";
import { ListInput, MapInput } from "./list-input";
import { ProviderInput } from "./provider-input";

/** Beschriftung links, Bedienelement rechts. Auf dem Handy untereinander. */
export function Field({
  label,
  help,
  error,
  changed,
  inline,
  htmlFor,
  children,
}: {
  label: string;
  help?: string;
  error?: string | null;
  changed?: boolean;
  /** Schalter bleiben auch auf dem Handy neben der Beschriftung. */
  inline?: boolean;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "py-3.5",
        inline
          ? "flex items-start justify-between gap-6"
          : "grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] sm:gap-8",
      )}
    >
      <div className="min-w-0">
        <label htmlFor={htmlFor} className="font-medium">
          {label}
          {changed && (
            <span
              className="bg-primary ml-2 inline-block size-1.5 rounded-full align-middle"
              title="Noch nicht übernommen"
            />
          )}
        </label>
        {help && (
          <p
            id={htmlFor && `${htmlFor}-help`}
            className="text-muted-foreground text-sm"
          >
            {help}
          </p>
        )}
        {inline && error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
      </div>
      <div className={cn("min-w-0", inline && "shrink-0 pt-0.5")}>
        {children}
        {!inline && error && (
          <p role="alert" className="text-destructive mt-1.5 text-sm">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

export function OptionField({ option }: { option: Option }) {
  const draft = useDraft();
  const id = useId();
  const [replacing, setReplacing] = useState(false);
  const { key, type } = option;
  if (!draft.supports(key)) return null;

  const value = draft.get(key);
  const error = draft.problem(key);
  const disabled = !draft.editable;
  const text = plain(value);
  /** Ab 0.30 kann ein Geheimnis auf eine Datei verweisen. */
  const file =
    type === "secret" && !draft.isChanged(key) && text.startsWith("file:")
      ? text.slice(5)
      : null;
  const describedBy = option.help ? `${id}-help` : undefined;

  let control: React.ReactNode;
  switch (type) {
    case "bool":
      control = (
        <Switch
          id={id}
          aria-describedby={describedBy}
          checked={value === true}
          disabled={disabled}
          onCheckedChange={(checked) => draft.set(key, checked)}
        />
      );
      break;
    case "select": {
      const known = option.options ?? [];
      const items = (
        known.some((o) => o.value === text) || !text
          ? known
          : [...known, { value: text, label: text }]
      ).filter((o) => o.value !== "DNS-01" || draft.generation !== "0.29");
      control = (
        <Select
          value={text}
          disabled={disabled}
          onValueChange={(next) => draft.set(key, next)}
        >
          <SelectTrigger
            id={id}
            aria-describedby={describedBy}
            className="w-full"
          >
            <SelectValue placeholder="Auswählen" />
          </SelectTrigger>
          <SelectContent>
            {items.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
      break;
    }
    case "list":
      control = (
        <ListInput
          label={option.label}
          value={Array.isArray(value) ? value.map(String) : []}
          item={option.item}
          placeholder={option.placeholder}
          disabled={disabled}
          onChange={(next) => draft.set(key, next)}
        />
      );
      break;
    case "map":
      control =
        key === "dns.challenge.provider" ? (
          <ProviderInput
            id={id}
            value={(value ?? {}) as Record<string, unknown>}
            saved={
              (draft.state?.file?.values[key]?.value ?? {}) as Record<
                string,
                unknown
              >
            }
            disabled={disabled}
            onChange={(next) => draft.set(key, next)}
          />
        ) : (
          <MapInput
            label={option.label}
            value={(value ?? {}) as Record<string, unknown>}
            disabled={disabled}
            onChange={(next) => draft.set(key, next)}
          />
        );
      break;
    case "secret":
      control =
        (value === HIDDEN || file) && !replacing ? (
          <div className="flex items-center gap-3">
            <span className="text-muted-foreground min-w-0 flex-1 break-all">
              {file ? `Aus der Datei ${file}` : "Hinterlegt"}
            </span>
            {!disabled && (
              <Button variant="outline" onClick={() => setReplacing(true)}>
                Ersetzen
              </Button>
            )}
          </div>
        ) : (
          <Input
            id={id}
            type="password"
            autoComplete="new-password"
            autoFocus={replacing}
            disabled={disabled}
            value={text === HIDDEN || file ? "" : text}
            onChange={(e) =>
              draft.set(
                key,
                e.target.value || (draft.isSet(key) ? HIDDEN : null),
              )
            }
            onBlur={() =>
              (text === HIDDEN || !draft.isChanged(key)) && setReplacing(false)
            }
          />
        );
      break;
    default:
      control = (
        <Input
          id={id}
          aria-describedby={describedBy}
          aria-invalid={error !== null}
          inputMode={
            type === "number" ? "numeric" : type === "url" ? "url" : undefined
          }
          spellCheck={false}
          autoCapitalize="none"
          disabled={disabled}
          placeholder={option.placeholder}
          value={
            type === "number" && value === 0 && option.placeholder ? "" : text
          }
          onChange={(e) => {
            const raw = e.target.value;
            if (type === "number")
              draft.set(
                key,
                raw === "" ? null : /^\d+$/.test(raw) ? Number(raw) : raw,
              );
            else draft.set(key, raw.trimStart());
          }}
        />
      );
  }

  return (
    <Field
      label={option.label}
      help={option.help}
      error={error}
      changed={draft.isChanged(key)}
      inline={type === "bool"}
      htmlFor={
        type === "list" || (type === "map" && key !== "dns.challenge.provider")
          ? undefined
          : id
      }
    >
      {control}
    </Field>
  );
}

/** Alle Einstellungen eines Bereichs, nach Gruppen; Seltenes eingeklappt. */
export function OptionGroups({
  section,
  only,
  hide = [],
}: {
  section: SectionId;
  only?: string[];
  hide?: string[];
}) {
  const { generation, isChanged, problem, get } = useDraft();
  const unused =
    get("database.type") === "postgres"
      ? "database.sqlite."
      : "database.postgres.";
  const options = optionsFor(generation, section).filter(
    (o) =>
      !hide.includes(o.key) &&
      !o.key.startsWith(unused) &&
      (!only || only.includes(o.group)),
  );
  const groups = [
    ...new Set(options.filter((o) => !o.rare).map((o) => o.group)),
  ];
  const rare = options.filter((o) => o.rare);
  // Offene Änderungen und Fehler dürfen nicht im Zugeklappten verschwinden.
  const mustOpen = rare.some((o) => isChanged(o.key) || problem(o.key));
  const [open, setOpen] = useState(false);

  return (
    <>
      {groups.map((group) => (
        <Section key={group} title={group || undefined}>
          <div className="-my-2 divide-y">
            {options
              .filter((o) => o.group === group && !o.rare)
              .map((o) => (
                <OptionField key={o.key} option={o} />
              ))}
          </div>
        </Section>
      ))}
      {rare.length > 0 && (
        <Collapsible open={open || mustOpen} onOpenChange={setOpen}>
          <section className="border-t py-4">
            <CollapsibleTrigger className="group -mx-2 flex w-[calc(100%+1rem)] items-center gap-2 rounded-lg px-2 py-2 text-left font-semibold">
              Selten gebraucht
              <ChevronDown className="text-muted-foreground size-4 transition-transform group-data-open:rotate-180" />
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="divide-y">
                {rare.map((o) => (
                  <OptionField key={o.key} option={o} />
                ))}
              </div>
            </CollapsibleContent>
          </section>
        </Collapsible>
      )}
    </>
  );
}

export const option = (key: string) => OPTION[key]!;
