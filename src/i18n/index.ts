import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";

import { formats } from "~/lib/format";
import type { Locale } from "./config";
import type de from "./messages/de";

export type Messages = typeof de;
type Shape<T> = { [K in keyof T]: T[K] extends string ? string : Shape<T[K]> };
/** Gleiche Schlüssel wie im Deutschen, eigene Texte. */
export type Translation = Shape<Messages>;

type Translate = ReturnType<typeof useTranslations<never>>;
type Leaves<T, Path extends string = ""> = {
  [K in keyof T & string]: T[K] extends string
    ? `${Path}${K}`
    : Leaves<T[K], `${Path}${K}.`>;
}[keyof T & string];
export type MessageKey = Leaves<Messages>;

declare module "next-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: Messages;
  }
}

/**
 * Texte und Schreibweisen einer Sprache. Hilfsfunktionen, die Text erzeugen,
 * bekommen das übergeben, damit sie im Browser und auf dem Server gleich
 * arbeiten.
 */
export const createI18n = (t: Translate, locale: Locale) => ({
  t,
  locale,
  /** Für Schlüssel aus Tabellen, zu denen keine Angaben gehören. */
  text: (key: MessageKey): string => t(key as never),
  /** Für Schlüssel, die erst zur Laufzeit feststehen. null: gibt es nicht. */
  lookup: (key: string): string | null =>
    t.has(key as never) ? t(key as never) : null,
  ...formats(locale, t("common.justNow")),
});
export type I18n = ReturnType<typeof createI18n>;

export function useI18n(): I18n {
  const t = useTranslations();
  const locale = useLocale();
  return useMemo(() => createI18n(t, locale), [t, locale]);
}
