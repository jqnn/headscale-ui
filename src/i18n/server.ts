import "server-only";

import { AsyncLocalStorage } from "node:async_hooks";
import type { Metadata } from "next";
import { createTranslator } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";

import { createI18n, type I18n, type MessageKey } from ".";
import type { Locale } from "./config";
import { MESSAGES } from "./messages";

const chosen = new AsyncLocalStorage<I18n>();

/** Like `useI18n`, for everything that runs on the server for a request. */
export const getI18n = async (): Promise<I18n> =>
  chosen.getStore() ?? createI18n(await getTranslations(), await getLocale());

/** For work that no request has asked for, and that no browser waits for. */
export const inLanguage = <T>(locale: Locale, work: () => Promise<T>) =>
  chosen.run(
    createI18n(
      createTranslator({ locale, messages: MESSAGES[locale] }),
      locale,
    ),
    work,
  );

/** Page title in the language of the request. */
export const titled = (key: MessageKey) => async (): Promise<Metadata> => ({
  title: (await getI18n()).text(key),
});
