/** Eigene DNS-Namen: lesen, was in der Datei steht, und prüfen, ob es geht. */
import type { I18n } from "~/i18n";

/** `type` ist frei, weil in alten Dateien auch Unbrauchbares stehen kann. */
export type DnsRecord = { name: string; type: string; value: string };

const KNOWN = ["name", "type", "value"];
const IP = /^(\d{1,3}(\.\d{1,3}){3}|[0-9a-f:]*:[0-9a-f:.]*(%\S+)?)$/i;

const text = (value: unknown) =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";

/**
 * Headscale nimmt die Feldnamen in jeder Schreibweise und leitet einen
 * fehlenden Typ aus der Adresse ab. null: Das ist keine Liste von Einträgen.
 */
export function parseRecords(
  raw: unknown,
): { records: DnsRecord[]; unknownFields: string[] } | null {
  // Eine leere Datei heißt für Headscale: keine Einträge.
  if (raw === undefined) return { records: [], unknownFields: [] };
  if (!Array.isArray(raw)) return null;
  const unknownFields = new Set<string>();
  const records: DnsRecord[] = [];
  for (const item of raw as unknown[]) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const fields: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(item)) {
      if (KNOWN.includes(key.toLowerCase())) fields[key.toLowerCase()] = value;
      else unknownFields.add(key);
    }
    const value = text(fields.value);
    records.push({
      name: text(fields.name),
      type: text(fields.type) || (value.includes(":") ? "AAAA" : "A"),
      value,
    });
  }
  return { records, unknownFields: [...unknownFields] };
}

/**
 * Was Headscale ab 0.30 ablehnt und dann nicht startet. Davor kommt so ein
 * Eintrag nur nie bei den Geräten an. Bewusst milder als `checkRecord`, das
 * für neue Einträge gilt.
 */
export function rejectedRecord(record: DnsRecord, { t }: I18n): string | null {
  const name = record.name.replace(/\.$/, "");
  if (
    !name ||
    name.length > 253 ||
    /\s/.test(name) ||
    name.split(".").some((label) => !label || label.length > 63)
  )
    return t("checks.badNameQuoted", { name: record.name });
  if (record.type !== "A" && record.type !== "AAAA")
    return t("checks.badType", { type: record.type });
  if (!IP.test(record.value))
    return t("checks.badTarget", {
      value: record.value,
      empty: String(!record.value),
    });
  return null;
}

const same = (a: DnsRecord, b: DnsRecord) =>
  a.name === b.name && a.type === b.type && a.value === b.value;

/** Einträge, die es in `before` noch nicht gab. */
export const newRecords = (before: DnsRecord[], after: DnsRecord[]) =>
  after.filter((record) => !before.some((old) => same(old, record)));
