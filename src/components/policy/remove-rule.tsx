"use client";

import { Trash2 } from "lucide-react";

import { Button } from "~/components/ui/button";
import { usePolicy } from "./use-policy";

/** Can be undone, so there is no question first. */
export function RemoveRule({
  label,
  next,
  message,
  onRemoved,
}: {
  label: string;
  /** The text without it. */
  next: (text: string) => string;
  message: string;
  onRemoved: () => void;
}) {
  const { text, commit, saving } = usePolicy();
  return (
    <Button
      type="button"
      variant="ghost"
      className="text-destructive hover:text-destructive -ml-3.5"
      busy={saving}
      onClick={() =>
        commit(next(text), message).then(onRemoved, () => undefined)
      }
    >
      <Trash2 />
      {label}
    </Button>
  );
}
