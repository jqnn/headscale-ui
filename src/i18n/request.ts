import { headers } from "next/headers";
import { getRequestConfig } from "next-intl/server";

import { pickLocale } from "./config";
import { MESSAGES } from "./messages";

export default getRequestConfig(async () => {
  const locale = pickLocale((await headers()).get("accept-language"));
  return { locale, messages: MESSAGES[locale] };
});
