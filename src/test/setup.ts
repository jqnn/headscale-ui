import { mock } from "bun:test";
import { createTranslator } from "next-intl";

import { createI18n } from "~/i18n";
import type { Locale } from "~/i18n/config";
import { MESSAGES } from "~/i18n/messages";

// "server-only" verweigert den Import außerhalb von Next.
void mock.module("server-only", () => ({}));

export const i18nFor = (locale: Locale) =>
  createI18n(createTranslator({ locale, messages: MESSAGES[locale] }), locale);
/** Die Prüfungen vergleichen deutsche Texte. */
export const de = i18nFor("de");
export const en = i18nFor("en");

// Außerhalb einer Anfrage gibt es keine Sprache.
void mock.module("~/i18n/server", () => ({
  getI18n: () => Promise.resolve(de),
}));
