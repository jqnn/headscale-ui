import { mock } from "bun:test";
import { createTranslator } from "next-intl";

import { createI18n } from "~/i18n";
import type { Locale } from "~/i18n/config";
import { MESSAGES } from "~/i18n/messages";

// "server-only" refuses to be imported outside of Next.
void mock.module("server-only", () => ({}));

export const i18nFor = (locale: Locale) =>
  createI18n(createTranslator({ locale, messages: MESSAGES[locale] }), locale);
/** The tests compare German texts. */
export const de = i18nFor("de");
export const en = i18nFor("en");

// Outside of a request there is no language.
void mock.module("~/i18n/server", () => ({
  getI18n: () => Promise.resolve(de),
  inLanguage: (_: Locale, work: () => Promise<unknown>) => work(),
}));
