import "server-only";

import { getI18n } from "~/i18n/server";
import { roleCan } from "~/lib/roles";
import { getViewer, type Viewer } from "~/server/auth/session";
import { Explained } from "~/server/explained";
import { log } from "~/server/log";

/** For addresses outside of tRPC. Errors arrive as plain text. */
export async function ownerOnly(
  answer: (owner: Viewer) => Promise<Response>,
): Promise<Response> {
  const [viewer, { t }] = await Promise.all([getViewer(), getI18n()]);
  if (!viewer) return new Response(t("errors.signIn"), { status: 401 });
  if (!roleCan(viewer.role, "owner"))
    return new Response(t("errors.notAllowed"), { status: 403 });
  try {
    return await answer(viewer);
  } catch (error) {
    if (error instanceof Explained)
      return new Response(error.message, { status: 400 });
    log.error("api", "request failed", { error });
    return new Response(t("errors.internal"), { status: 500 });
  }
}
