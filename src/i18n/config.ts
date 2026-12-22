/** Sprachen der Oberfläche. Eine neue braucht nur einen Eintrag und ihre Datei in `messages`. */
export const LOCALES = ["de", "en"] as const;
export type Locale = (typeof LOCALES)[number];

/** Für alle, deren Browser keine der Sprachen nennt. */
const FALLBACK: Locale = "en";

/** Die Sprache des Browsers: die erste passende aus "Accept-Language". */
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
