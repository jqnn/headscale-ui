import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { type NextRequest } from "next/server";

import { env } from "~/env";
import { errorId } from "~/server/api/error-id";
import { appRouter } from "~/server/api/root";
import { createTRPCContext } from "~/server/api/trpc";
import { log } from "~/server/log";

/** Other sites must not trigger anything on behalf of the signed-in browser. */
function isForeign(req: NextRequest): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site) return site !== "same-origin" && site !== "none";
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  return new URL(origin).host !== host;
}

const handler = (req: NextRequest) => {
  if (req.method === "POST" && isForeign(req))
    return new Response("Foreign origin", { status: 403 });
  return fetchRequestHandler({
    // Depending on the Next version, the address contains the base path or not.
    endpoint: new URL(req.url).pathname.replace(/(\/api\/trpc).*$/, "$1"),
    req,
    router: appRouter,
    createContext: () => createTRPCContext({ headers: req.headers }),
    onError: ({ path, error }) => {
      if (
        error.code === "INTERNAL_SERVER_ERROR" ||
        env.NODE_ENV === "development"
      )
        log.error("api", "request failed", {
          id: errorId(error) ?? undefined,
          path,
          error,
        });
    },
  });
};

export { handler as GET, handler as POST };
