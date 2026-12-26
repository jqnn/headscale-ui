const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 86_400],
  ["month", 30 * 86_400],
  ["day", 86_400],
  ["hour", 3600],
  ["minute", 60],
];

type Words = { justNow: string; unknown: string };

function build(locale: string, { justNow, unknown }: Words) {
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const times = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const moments = new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const months = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
  });
  const lists = new Intl.ListFormat(locale, { type: "conjunction" });
  const amount = (unit: string) =>
    new Intl.NumberFormat(locale, {
      style: "unit",
      unit,
      maximumFractionDigits: 1,
    });
  const [kilobytes, megabytes] = [amount("kilobyte"), amount("megabyte")];
  /** Intl throws for something that is not a date, and the page would go. */
  const safely =
    (format: Intl.DateTimeFormat) =>
    (iso: string | Date): string => {
      const at = new Date(iso);
      return isNaN(at.getTime()) ? unknown : format.format(at);
    };
  return {
    /** "3 days ago", "in 4 months" */
    ago: (iso: string | Date): string => {
      const seconds = (new Date(iso).getTime() - Date.now()) / 1000;
      if (isNaN(seconds)) return unknown;
      for (const [unit, size] of STEPS)
        if (Math.abs(seconds) >= size)
          return relative.format(Math.trunc(seconds / size), unit);
      return justNow;
    },
    date: safely(dates),
    dateTime: safely(times),
    /** Short and exact, for a list with many entries of the same day. */
    moment: safely(moments),
    monthYear: safely(months),
    /** "48.2 kB" */
    size: (bytes: number) =>
      bytes < 1e6
        ? kilobytes.format(bytes / 1e3)
        : megabytes.format(bytes / 1e6),
    /** "Mira, Theo and Ruth" */
    listing: (items: string[]) => lists.format(items),
    /** Like `listing`, when the entries should become elements of their own. */
    listParts: (items: string[]) => lists.formatToParts(items),
    byName: new Intl.Collator(locale, { numeric: true }).compare,
  };
}

const built = new Map<string, ReturnType<typeof build>>();

/** Date, time and lists in one language. Available through `useI18n`. */
export function formats(locale: string, words: Words) {
  const known = built.get(locale) ?? build(locale, words);
  built.set(locale, known);
  return known;
}

export const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString();
export const daysUntil = (iso: string) =>
  Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);

export const capital = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

/** A configuration value as text; lists and objects as JSON. */
export function plain(value: unknown): string {
  if (value === undefined || value === null) return "";
  return typeof value === "string" ? value : JSON.stringify(value);
}
