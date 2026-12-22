import "server-only";

import { db } from "~/server/db";

export async function audit(
  actor: string,
  action: string,
  target?: string,
  detail?: string,
) {
  await db.auditEvent.create({ data: { actor, action, target, detail } });
}
