"use client";

import { Plus } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { tagName } from "~/lib/nodes";
import { useTags } from "./use-policy";

export function TagPicker({
  value,
  onChange,
}: {
  value: string[];
  onChange: (next: string[]) => void;
}) {
  const { known, canCreate } = useTags();
  const [text, setText] = useState("");
  const id = useId();
  const all = [...new Set([...known, ...value])];
  const name = text.trim().toLowerCase().replace(/^tag:/, "");
  const valid = /^[a-z][a-z0-9-]*$/.test(name);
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
                {tagName(tag)}
              </label>
            </li>
          ))}
        </ul>
      )}
      {canCreate ? (
        <div className="flex gap-2">
          <Input
            id={id}
            aria-label="Neuer Tag"
            placeholder="Neuer Tag, zum Beispiel server"
            value={text}
            aria-invalid={text !== "" && !valid}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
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
            Anlegen
          </Button>
        </div>
      ) : (
        all.length === 0 && (
          <p className="text-muted-foreground">
            Es gibt noch keine Tags. Lege sie unter Zugriff in den Regeln an.
          </p>
        )
      )}
      {text !== "" && !valid && (
        <p className="text-destructive text-sm">
          Ein Tag beginnt mit einem Buchstaben und besteht aus Buchstaben,
          Ziffern und Bindestrichen.
        </p>
      )}
    </div>
  );
}
