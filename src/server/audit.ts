import "server-only";

import { db } from "~/server/db";
import { log } from "~/server/log";

export async function audit(
  actor: string,
  action: string,
  target?: string,
  detail?: string,
) {
  await db.auditEvent.create({ data: { actor, action, target, detail } });
  log.info("audit", action, { actor, target, detail });
}
