"use client";

import { Clock } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

import { useI18n } from "~/i18n";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { useFieldError } from "~/hooks/use-field-error";
import { FormRow } from "../app/form-dialog";

const HOUR = 60 * 60_000;
/** Offered lengths of time, in hours. */
const LENGTHS = [
  { hours: 1, label: "until.oneHour" },
  { hours: 8, label: "until.eightHours" },
  { hours: 24, label: "keys.oneDay" },
  { hours: 7 * 24, label: "keys.oneWeek" },
  { hours: 30 * 24, label: "until.thirtyDays" },
] as const;

const FOREVER = "forever";
const CUSTOM = "custom";

/** The form that the browser's input for date and time works with. */
const local = (iso: string) => {
  const at = new Date(iso);
  return new Date(at.getTime() - at.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
};

/** Whether a rule with this end would still be there after saving. */
export const isAhead = (until: string | undefined) =>
  !until || Date.parse(until) > Date.now();

/** How long a rule is valid. undefined: until someone removes it. */
export function Until({
  value,
  onChange,
}: {
  value: string | undefined;
  onChange: (until: string | undefined) => void;
}) {
  const { t } = useI18n();
  const [choice, setChoice] = useState(value ? CUSTOM : FOREVER);
  const { error, on } = useFieldError(
    choice === CUSTOM && !isAhead(value) ? t("until.past") : null,
  );
  return (
    <FormRow
      label={t("until.ask")}
      htmlFor="rule-until"
      help={value ? t("until.help") : undefined}
      error={error}
    >
      <div className="flex flex-wrap gap-2">
        <Select
          value={choice}
          onValueChange={(next) => {
            setChoice(next);
            if (next === FOREVER) onChange(undefined);
            else
              onChange(
                new Date(
                  Date.now() + (next === CUSTOM ? 24 : Number(next)) * HOUR,
                ).toISOString(),
              );
          }}
        >
          <SelectTrigger id="rule-until" className="min-w-0 flex-1 basis-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={FOREVER}>{t("until.forever")}</SelectItem>
            {LENGTHS.map(({ hours, label }) => (
              <SelectItem key={hours} value={String(hours)}>
                {t(label)}
              </SelectItem>
            ))}
            <SelectItem value={CUSTOM}>{t("until.custom")}</SelectItem>
          </SelectContent>
        </Select>
        {choice === CUSTOM && (
          <Input
            type="datetime-local"
            aria-label={t("until.when")}
            aria-invalid={error !== null}
            aria-describedby="rule-until-note"
            className="w-56"
            {...on}
            value={value ? local(value) : ""}
            onChange={({ target }) =>
              // While a date is only half typed, the browser reports nothing.
              target.value && onChange(new Date(target.value).toISOString())
            }
          />
        )}
      </div>
    </FormRow>
  );
}

const never = () => () => undefined;

/** When a rule ends on its own, below its sentence. */
export function Ending({ until }: { until: string | undefined }) {
  const { t, ago, dateTime } = useI18n();
  // The server can be in another time zone, so only the browser names a time.
  const here = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  if (!until) return null;
  return (
    <span className="mt-0.5 flex min-h-5 items-center gap-1.5 text-sm">
      <Clock aria-hidden className="text-muted-foreground size-3.5 shrink-0" />
      {here &&
        (isAhead(until)
          ? t("until.ends", { when: ago(until), at: dateTime(until) })
          : t("until.over"))}
    </span>
  );
}
