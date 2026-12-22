const relative = new Intl.RelativeTimeFormat("de", { numeric: "auto" });
const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 365 * 86_400],
  ["month", 30 * 86_400],
  ["day", 86_400],
  ["hour", 3600],
  ["minute", 60],
];

/** "vor 3 Tagen", "in 4 Monaten" */
export function ago(iso: string | Date): string {
  const seconds = (new Date(iso).getTime() - Date.now()) / 1000;
  for (const [unit, size] of STEPS)
    if (Math.abs(seconds) >= size)
      return relative.format(Math.trunc(seconds / size), unit);
  return "gerade eben";
}

export const date = (iso: string | Date) =>
  new Intl.DateTimeFormat("de", { dateStyle: "medium" }).format(new Date(iso));
export const dateTime = (iso: string | Date) =>
  new Intl.DateTimeFormat("de", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(iso));
export const monthYear = (iso: string) =>
  new Intl.DateTimeFormat("de", { month: "long", year: "numeric" }).format(
    new Date(iso),
  );

export const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString();
export const daysUntil = (iso: string) =>
  Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);

export const count = (n: number, one: string, many: string) =>
  `${n} ${n === 1 ? one : many}`;

/** "Mira, Theo und Ruth" */
export const listing = (items: string[]) =>
  new Intl.ListFormat("de", { type: "conjunction" }).format(items);

/** Ein Wert aus der Konfiguration als Text; Listen und Objekte als JSON. */
export function plain(value: unknown): string {
  if (value === undefined || value === null) return "";
  return typeof value === "string" ? value : JSON.stringify(value);
}
