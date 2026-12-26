import { createReadStream } from "node:fs";
import { Readable } from "node:stream";

import { ownerOnly } from "~/server/api/owner-only";
import { openBackup } from "~/server/backup";

export const dynamic = "force-dynamic";

/** The file contains every key there is, so only the owner gets it. */
export const GET = (
  request: Request,
  { params }: { params: Promise<{ name: string }> },
) =>
  ownerOnly(async (owner) => {
    const { name } = await params;
    const { file, size } = await openBackup(name, owner.username);
    return new Response(
      Readable.toWeb(createReadStream(file)) as unknown as ReadableStream,
      {
        headers: {
          "Content-Type": "application/gzip",
          "Content-Length": String(size),
          "Content-Disposition": `attachment; filename="${name}"`,
          "Cache-Control": "no-store",
        },
      },
    );
  });
