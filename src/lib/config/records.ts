/** Custom DNS names: read what is in the file and check whether it works. */
import type { I18n } from "~/i18n";

/** `type` is unrestricted, because old files may contain unusable values. */
export type DnsRecord = { name: string; type: string; value: string };

const KNOWN = ["name", "type", "value"];
const IP = /^(\d{1,3}(\.\d{1,3}){3}|[0-9a-f:]*:[0-9a-f:.]*(%\S+)?)$/i;

const text = (value: unknown) =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";

/**
 * Headscale accepts the field names in any capitalization and derives a missing
 * type from the address. null: this is not a list of records.
 */
export function parseRecords(
  raw: unknown,
): { records: DnsRecord[]; unknownFields: string[] } | null {
  // To Headscale, an empty file means: no records.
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
 * What Headscale rejects from 0.30 on, and then does not start. Before that,
 * such a record merely never reaches the devices. Deliberately more lenient
 * than `checkRecord`, which applies to new records.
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

/** Records that did not exist in `before`. */
export const newRecords = (before: DnsRecord[], after: DnsRecord[]) =>
  after.filter((record) => !before.some((old) => same(old, record)));
