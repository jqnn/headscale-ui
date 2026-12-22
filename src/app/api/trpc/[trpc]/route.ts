import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { type NextRequest } from "next/server";

import { env } from "~/env";
import { appRouter } from "~/server/api/root";
import { createTRPCContext } from "~/server/api/trpc";

/** Fremde Seiten dürfen im Namen des angemeldeten Browsers nichts auslösen. */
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
    return new Response("Fremder Ursprung", { status: 403 });
  return fetchRequestHandler({
    endpoint: "/api/trpc",
    req,
    router: appRouter,
    createContext: () => createTRPCContext({ headers: req.headers }),
    onError:
      env.NODE_ENV === "development"
        ? ({ path, error }) => {
            console.error(`tRPC ${path ?? "?"}: ${error.message}`);
          }
        : ({ path, error }) => {
            if (error.code === "INTERNAL_SERVER_ERROR")
              console.error(`tRPC ${path ?? "?"}:`, error);
          },
  });
};

export { handler as GET, handler as POST };
