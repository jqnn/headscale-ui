"use client";

import { Plus } from "lucide-react";
import { useId, useState } from "react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { useFieldError } from "~/hooks/use-field-error";
import { tagName } from "~/lib/nodes";
import { LABEL } from "~/lib/validate";
import { FieldError } from "../app/failure";
import { useTags } from "./use-policy";

export function TagPicker({
  value,
  onChange,
}: {
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const { t } = useI18n();
  const { known, canCreate } = useTags();
  const [text, setText] = useState("");
  const id = useId();
  const all = [...new Set([...known, ...value])];
  const name = text.trim().toLowerCase().replace(/^tag:/, "");
  const valid = LABEL.test(name);
  const { error, on } = useFieldError(name && !valid ? t("tags.rules") : null);
  const add = () => {
    if (!valid) return;
    onChange([...new Set([...value, `tag:${name}`])]);
    setText("");
  };

  return (
    <div className="space-y-3">
      {all.length > 0 && (
        <ul className="max-h-56 overflow-y-auto">
          {all.map((tag) => (
            <li key={tag}>
              <label className="hover:bg-muted -mx-2 flex min-h-10 items-center gap-3 rounded-lg px-2">
                <Checkbox
                  checked={value.includes(tag)}
                  onCheckedChange={(on) =>
                    onChange(
                      on === true
                        ? [...value, tag]
                        : value.filter((t) => t !== tag),
                    )
                  }
                />
                <span className="min-w-0 truncate">{tagName(tag)}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {canCreate ? (
        <div className="flex gap-2">
          <Input
            id={id}
            aria-label={t("tags.new")}
            placeholder={t("tags.newPlaceholder")}
            value={text}
            aria-invalid={error !== null}
            {...on}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              on.onKeyDown(e);
              if (e.key !== "Enter") return;
              e.preventDefault();
              add();
            }}
          />
          <Button
            type="button"
            variant="outline"
            disabled={!valid}
            onClick={add}
          >
            <Plus />
            {t("common.create")}
          </Button>
        </div>
      ) : (
        all.length === 0 && (
          <p className="text-muted-foreground">{t("tags.none")}</p>
        )
      )}
      {error && <FieldError>{error}</FieldError>}
    </div>
  );
}
