import { createHash, timingSafeEqual } from "node:crypto";

import { env } from "~/env";
import { headscale } from "~/server/headscale";
import app from "../../../../package.json";

export const dynamic = "force-dynamic";

const digest = (text: string) => createHash("sha256").update(text).digest();

/** Versions and state for monitoring. Not available without INFO_SECRET. */
export async function GET(request: Request) {
  if (!env.INFO_SECRET) return new Response("Not found", { status: 404 });
  const given = request.headers.get("authorization") ?? "";
  if (!timingSafeEqual(digest(given), digest(`Bearer ${env.INFO_SECRET}`)))
    return new Response("Unauthorized", {
      status: 401,
      headers: { "WWW-Authenticate": "Bearer" },
    });
  const server = await headscale()
    .then(async (client) => ({
      reachable: true,
      version: client.version,
      healthy: (await client.health()).healthy,
    }))
    .catch(() => ({ reachable: false, version: null, healthy: false }));
  return Response.json({
    status: server.healthy ? "ok" : "degraded",
    version: process.env.HSUI_VERSION?.replace(/^v/, "") || app.version,
    headscale: server,
    runtime: { node: process.versions.node, platform: process.platform },
  });
}
