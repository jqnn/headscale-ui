"use client";

import { useState } from "react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { useFieldError } from "~/hooks/use-field-error";
import { Confirm } from "../app/confirm";
import { CodeLine } from "../app/copy-button";
import { FormRow } from "../app/form-dialog";
import { Loaded, type Loadable } from "../app/loaded";
import { RowsSkeleton } from "../app/skeletons";

export type Secret = {
  title: string;
  text: string;
  values: { label: string; value: string }[];
};
type Row = {
  id: string;
  title: string;
  text: string;
  revoke?: { title: string; text: string; run: () => Promise<unknown> };
};

/** Days for which a key is valid. */
const DURATIONS = [
  { days: 1, label: "keys.oneDay" },
  { days: 7, label: "keys.oneWeek" },
  { days: 30 },
  { days: 90 },
  { days: 365, label: "keys.oneYear" },
] as const;

const CUSTOM = "custom";
const MAX_DAYS = 3650;

/** Empty or nonsensical values cannot be submitted. */
export const validDays = (days: string) =>
  /^\d+$/.test(days) && Number(days) >= 1 && Number(days) <= MAX_DAYS;

export function Duration({
  value,
  onChange,
}: {
  value: string;
  onChange: (days: string) => void;
}) {
  const { t } = useI18n();
  const [custom, setCustom] = useState(false);
  const help = t("keys.customHelp", { max: MAX_DAYS });
  const { error, on } = useFieldError(
    custom && value !== "" && !validDays(value) ? help : null,
  );
  return (
    <FormRow
      label={t("keys.validFor")}
      htmlFor="key-duration"
      help={custom ? help : undefined}
      error={error}
    >
      <div className="flex gap-2">
        <Select
          value={custom ? CUSTOM : value}
          onValueChange={(next) => {
            setCustom(next === CUSTOM);
            if (next !== CUSTOM) onChange(next);
          }}
        >
          <SelectTrigger id="key-duration" className="min-w-0 flex-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DURATIONS.map((d) => (
              <SelectItem key={d.days} value={String(d.days)}>
                {"label" in d ? t(d.label) : t("keys.days", { n: d.days })}
              </SelectItem>
            ))}
            <SelectItem value={CUSTOM}>{t("keys.custom")}</SelectItem>
          </SelectContent>
        </Select>
        {custom && (
          <Input
            type="number"
            autoFocus
            min={1}
            max={MAX_DAYS}
            aria-label={t("keys.customDays")}
            aria-invalid={error !== null}
            aria-describedby="key-duration-note"
            {...on}
            className="w-28"
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        )}
      </div>
    </FormRow>
  );
}

export function Rows<T>({
  query,
  failed,
  rows,
  empty,
}: {
  query: Loadable<T>;
  /** What to say if there is no answer. */
  failed: string;
  rows: (data: T) => Row[];
  empty: React.ReactNode;
}) {
  const { t } = useI18n();
  return (
    <Loaded
      query={query}
      loading={t("keys.loading")}
      failed={failed}
      skeleton={<RowsSkeleton rows={2} />}
    >
      {(data) => {
        const list = rows(data);
        return list.length ? (
          <List rows={list} />
        ) : (
          <div className="text-muted-foreground">{empty}</div>
        );
      }}
    </Loaded>
  );
}

function List({ rows }: { rows: Row[] }) {
  const { t } = useI18n();
  const [asking, setAsking] = useState<Row | null>(null);
  return (
    <>
      <ul className="divide-y border-y">
        {rows.map((row) => (
          <li key={row.id} className="flex min-h-16 items-center gap-4 py-2.5">
            <div className="min-w-0 flex-1">
              <p
                className="line-clamp-2 font-medium wrap-anywhere"
                title={row.title}
              >
                {row.title}
              </p>
              <p className="text-muted-foreground text-sm wrap-anywhere">
                {row.text}
              </p>
            </div>
            {row.revoke && (
              <Button variant="outline" onClick={() => setAsking(row)}>
                {t("keys.revoke")}
              </Button>
            )}
          </li>
        ))}
      </ul>
      <Confirm
        open={asking !== null}
        onOpenChange={() => setAsking(null)}
        title={asking?.revoke?.title ?? ""}
        confirm={t("keys.revoke")}
        destructive
        onConfirm={async () => asking?.revoke?.run()}
      >
        {asking?.revoke?.text}
      </Confirm>
    </>
  );
}

export function SecretDialog({
  secret,
  onClose,
}: {
  secret: Secret | null;
  onClose: () => void;
}) {
  const { t } = useI18n();
  return (
    <Dialog open={secret !== null} onOpenChange={(open) => !open && onClose()}>
      {/* A click beside it must not make the key disappear. */}
      <DialogContent onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{secret?.title}</DialogTitle>
          <DialogDescription>{secret?.text}</DialogDescription>
        </DialogHeader>
        {secret?.values.map((v) => (
          <div key={v.label} className="space-y-1.5">
            {secret.values.length > 1 && (
              <p className="font-medium">{v.label}</p>
            )}
            <CodeLine
              text={v.value}
              label={t("common.copyItem", { name: v.label })}
            />
          </div>
        ))}
        <DialogFooter>
          <Button onClick={onClose}>{t("common.done")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
