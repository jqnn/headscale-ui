import { useLocale, useTranslations } from "next-intl";
import { useMemo } from "react";

import { formats } from "~/lib/format";
import type { Locale } from "./config";
import type de from "./messages/de";

export type Messages = typeof de;
type Shape<T> = { [K in keyof T]: T[K] extends string ? string : Shape<T[K]> };
/** Same keys as in German, with its own texts. */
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
 * Texts and formats of one language. Helper functions that produce text are
 * given this, so that they work the same in the browser and on the server.
 */
export const createI18n = (t: Translate, locale: Locale) => ({
  t,
  locale,
  /** For keys from tables that take no arguments. */
  text: (key: MessageKey): string => t(key as never),
  /** For keys that are only known at runtime. null: does not exist. */
  lookup: (key: string): string | null =>
    t.has(key as never) ? t(key as never) : null,
  ...formats(locale, {
    justNow: t("common.justNow"),
    unknown: t("common.unknown"),
  }),
});
export type I18n = ReturnType<typeof createI18n>;

export function useI18n(): I18n {
  const t = useTranslations();
  const locale = useLocale();
  return useMemo(() => createI18n(t, locale), [t, locale]);
}
