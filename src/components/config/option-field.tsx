"use client";

import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";

import { useI18n } from "~/i18n";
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
import { useFieldError } from "~/hooks/use-field-error";
import {
  OPTION,
  optionsFor,
  type Option,
  type OptionGroup,
  type SectionId,
} from "~/lib/config/catalog";
import { HIDDEN } from "~/lib/config/document";
import { optionText } from "~/lib/config/text";
import { plain } from "~/lib/format";
import { cn } from "~/lib/utils";
import { FieldError } from "../app/failure";
import { Section } from "../app/page";
import { useDraft } from "./draft";
import { ListInput, MapInput } from "./list-input";
import { ProviderInput } from "./provider-input";

/** Label on the left, control on the right. Stacked on phones. */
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
  /** Switches stay next to the label on phones too. */
  inline?: boolean;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  const noteId = htmlFor && `${htmlFor}-error`;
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
              title={t("config.notApplied")}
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
          <FieldError id={noteId} className="mt-1">
            {error}
          </FieldError>
        )}
      </div>
      <div className={cn("min-w-0", inline && "shrink-0 pt-0.5")}>
        {children}
        {!inline && error && (
          <FieldError id={noteId} className="mt-1.5">
            {error}
          </FieldError>
        )}
      </div>
    </div>
  );
}

export function OptionField({ option }: { option: Option }) {
  const i18n = useI18n();
  const { t } = i18n;
  const {
    label,
    help,
    placeholder,
    value: valueText,
  } = optionText(option, i18n);
  const draft = useDraft();
  const id = useId();
  const [replacing, setReplacing] = useState(false);
  const { key, type } = option;
  const { error, on } = useFieldError(draft.problem(key));
  if (!draft.supports(key)) return null;

  const value = draft.get(key);
  const disabled = !draft.mayEdit(option.section);
  const text = plain(value);
  /** From 0.30 on, a secret can refer to a file. */
  const file =
    type === "secret" && !draft.isChanged(key) && text.startsWith("file:")
      ? text.slice(5)
      : null;
  const describedBy =
    [help && `${id}-help`, error && `${id}-error`].filter(Boolean).join(" ") ||
    undefined;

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
        known.includes(text) || !text ? known : [...known, text]
      ).filter((o) => o !== "DNS-01" || draft.generation === "0.30");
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
            <SelectValue placeholder={t("common.select")} />
          </SelectTrigger>
          <SelectContent>
            {items.map((o) => (
              <SelectItem key={o} value={o}>
                {valueText(o)}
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
          label={label}
          value={Array.isArray(value) ? value.map(String) : []}
          item={option.item}
          placeholder={placeholder}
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
            label={label}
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
              {file ? t("common.fromFile", { path: file }) : t("common.stored")}
            </span>
            {!disabled && (
              <Button variant="outline" onClick={() => setReplacing(true)}>
                {t("common.replace")}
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
            aria-invalid={error !== null}
            aria-describedby={describedBy}
            {...on}
            onBlur={() => {
              on.onBlur();
              if (text === HIDDEN || !draft.isChanged(key)) setReplacing(false);
            }}
          />
        );
      break;
    default:
      control = (
        <Input
          id={id}
          aria-describedby={describedBy}
          aria-invalid={error !== null}
          {...on}
          inputMode={
            type === "number" ? "numeric" : type === "url" ? "url" : undefined
          }
          spellCheck={false}
          autoCapitalize="none"
          disabled={disabled}
          placeholder={placeholder}
          value={type === "number" && value === 0 && placeholder ? "" : text}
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
      label={label}
      help={help}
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

/** All settings of a section, by group; rarely used ones are collapsed. */
export function OptionGroups({
  section,
  only,
  hide = [],
}: {
  section: SectionId;
  only?: OptionGroup[];
  hide?: string[];
}) {
  const { t } = useI18n();
  const { generation, isChanged, problem, get } = useDraft();
  const unused =
    get("database.type") === "postgres"
      ? "database.sqlite."
      : "database.postgres.";
  const options = optionsFor(generation, section).filter(
    (o) =>
      !hide.includes(o.key) &&
      !o.key.startsWith(unused) &&
      (!only || (o.group !== null && only.includes(o.group))),
  );
  const groups = [
    ...new Set(options.filter((o) => !o.rare).map((o) => o.group)),
  ];
  const rare = options.filter((o) => o.rare);
  // Pending changes and errors must not disappear inside the collapsed part.
  const mustOpen = rare.some((o) => isChanged(o.key) || problem(o.key));
  const [open, setOpen] = useState(false);

  return (
    <>
      {groups.map((group) => (
        <Section
          key={group}
          title={group ? t(`optionGroups.${group}`) : undefined}
        >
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
              {t("config.rare")}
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
