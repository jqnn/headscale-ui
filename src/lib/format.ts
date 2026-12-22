const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 86_400],
  ["month", 30 * 86_400],
  ["day", 86_400],
  ["hour", 3600],
  ["minute", 60],
];

function build(locale: string, justNow: string) {
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  const times = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  });
  const months = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
  });
  const lists = new Intl.ListFormat(locale, { type: "conjunction" });
  return {
    /** "vor 3 Tagen", "in 4 Monaten" */
    ago: (iso: string | Date): string => {
      const seconds = (new Date(iso).getTime() - Date.now()) / 1000;
      for (const [unit, size] of STEPS)
        if (Math.abs(seconds) >= size)
          return relative.format(Math.trunc(seconds / size), unit);
      return justNow;
    },
    date: (iso: string | Date) => dates.format(new Date(iso)),
    dateTime: (iso: string | Date) => times.format(new Date(iso)),
    monthYear: (iso: string) => months.format(new Date(iso)),
    /** "Mira, Theo und Ruth" */
    listing: (items: string[]) => lists.format(items),
    /** Wie `listing`, wenn die Einträge eigene Elemente werden sollen. */
    listParts: (items: string[]) => lists.formatToParts(items),
    byName: (a: string, b: string) =>
      a.localeCompare(b, locale, { numeric: true }),
  };
}

const built = new Map<string, ReturnType<typeof build>>();

/** Datum, Zeit und Aufzählungen in einer Sprache. Kommt über `useI18n`. */
export function formats(locale: string, justNow: string) {
  const known = built.get(locale) ?? build(locale, justNow);
  built.set(locale, known);
  return known;
}

export const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString();
export const daysUntil = (iso: string) =>
  Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);

export const capital = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

/** Ein Wert aus der Konfiguration als Text; Listen und Objekte als JSON. */
export function plain(value: unknown): string {
  if (value === undefined || value === null) return "";
  return typeof value === "string" ? value : JSON.stringify(value);
}
