/** Other sites must not trigger anything on behalf of the signed-in browser. */
export function isForeign({ headers }: Request): boolean {
  const site = headers.get("sec-fetch-site");
  if (site) return site !== "same-origin" && site !== "none";
  const origin = headers.get("origin");
  if (!origin) return false;
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  return new URL(origin).host !== host;
}
