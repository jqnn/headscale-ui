"use client";

import { Plus, X } from "lucide-react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import {
  SelectorIcon,
  SelectorPicker,
  useSelectorText,
  type Side,
} from "./selector";

/** Ausgewählte Personen, Gruppen, Tags als Marken, mit Knopf zum Ergänzen. */
export function SelectorList({
  label,
  side,
  value,
  onChange,
  add,
}: {
  label: string;
  side: Side;
  value: string[];
  onChange: (next: string[]) => void;
  add?: string;
}) {
  const { t } = useI18n();
  const words = useSelectorText(side.endsWith("dst") ? "dst" : "src");
  return (
    <div
      role="group"
      aria-label={label}
      className="flex flex-wrap items-center gap-2"
    >
      {value.map((selector) => (
        <span
          key={selector}
          className="bg-secondary flex h-9.5 max-w-full items-center gap-2 rounded-[9px] pr-1 pl-2.5"
        >
          <SelectorIcon selector={selector} />
          <span className="truncate">{words(selector)}</span>
          <button
            type="button"
            aria-label={t("common.removeItem", { name: words(selector) })}
            className="text-muted-foreground hover:text-foreground grid size-7 place-items-center rounded-md"
            onClick={() => onChange(value.filter((v) => v !== selector))}
          >
            <X className="size-4" />
          </button>
        </span>
      ))}
      <SelectorPicker
        side={side}
        chosen={value}
        onPick={(s) =>
          onChange(
            value.includes(s) ? value.filter((v) => v !== s) : [...value, s],
          )
        }
      >
        <Button type="button" variant="outline">
          <Plus />
          {add ?? t("common.add")}
        </Button>
      </SelectorPicker>
    </div>
  );
}
