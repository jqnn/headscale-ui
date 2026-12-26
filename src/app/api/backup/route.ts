import { Readable } from "node:stream";
import type { ReadableStream } from "node:stream/web";

import { isForeign } from "~/server/api/foreign";
import { ownerOnly } from "~/server/api/owner-only";
import { receiveBackup } from "~/server/backup";

/** Whoever restores a file decides what Headscale does from then on. */
export const POST = (request: Request) =>
  ownerOnly(async (owner) => {
    if (isForeign(request))
      return new Response("Foreign origin", { status: 403 });
    if (!request.body) return new Response("No content", { status: 400 });
    // The same thing, just described by someone else.
    const content = request.body as unknown as ReadableStream;
    await receiveBackup(Readable.fromWeb(content), owner.username);
    return new Response(null, { status: 204 });
  });
