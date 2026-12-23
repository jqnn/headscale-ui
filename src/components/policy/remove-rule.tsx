"use client";

import { Trash2 } from "lucide-react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { removeAt } from "~/lib/policy/model";
import { usePolicy } from "./use-policy";

/** Can be undone, so there is no question first. */
export function RemoveRule({
  path,
  message,
  onRemoved,
}: {
  path: (string | number)[];
  message: string;
  onRemoved: () => void;
}) {
  const { t } = useI18n();
  const { text, commit, saving } = usePolicy();
  return (
    <Button
      type="button"
      variant="ghost"
      className="text-destructive hover:text-destructive -ml-3.5"
      busy={saving}
      onClick={() =>
        commit(removeAt(text, path), message).then(onRemoved, () => undefined)
      }
    >
      <Trash2 />
      {t("rules.remove")}
    </Button>
  );
}
