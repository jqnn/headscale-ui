import "server-only";

import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { createI18n, type I18n, type MessageKey } from ".";

/** Wie `useI18n`, für alles, was auf dem Server zu einer Anfrage läuft. */
export const getI18n = async (): Promise<I18n> =>
  createI18n(await getTranslations(), await getLocale());

/** Seitentitel in der Sprache der Anfrage. */
export const titled = (key: MessageKey) => async (): Promise<Metadata> => ({
  title: (await getI18n()).text(key),
});
