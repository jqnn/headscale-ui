/**
 * Languages of the interface. A new one only needs an entry and its file in
 * `messages`.
 */
export const LOCALES = ["de", "en"] as const;
export type Locale = (typeof LOCALES)[number];

/** For everyone whose browser names none of the languages. */
const FALLBACK: Locale = "en";

/** The browser's language: the first match from "Accept-Language". */
export function pickLocale(accepted: string | null): Locale {
  return (
    (accepted ?? "")
      .split(",")
      .map((entry) => {
        const [tag = "", ...params] = entry.trim().split(";");
        const q = params.find((p) => p.trim().startsWith("q="));
        return {
          language: tag.toLowerCase().split("-")[0]!,
          weight: q ? Number(q.trim().slice(2)) : 1,
        };
      })
      .filter(({ weight }) => weight > 0)
      .sort((a, b) => b.weight - a.weight)
      .map(({ language }) => LOCALES.find((locale) => locale === language))
      .find(Boolean) ?? FALLBACK
  );
}
