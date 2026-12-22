import "server-only";

import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";

import { createI18n, type I18n, type MessageKey } from ".";

/** Like `useI18n`, for everything that runs on the server for a request. */
export const getI18n = async (): Promise<I18n> =>
  createI18n(await getTranslations(), await getLocale());

/** Page title in the language of the request. */
export const titled = (key: MessageKey) => async (): Promise<Metadata> => ({
  title: (await getI18n()).text(key),
});
