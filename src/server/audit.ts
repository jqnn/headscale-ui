import "server-only";

import type { AuditEvent } from "../../generated/prisma/client";
import type { I18n } from "~/i18n";
import { actorName, AREAS, auditText, type Area } from "~/lib/audit-text";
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

export type AuditFilter = {
  /** Every word has to occur in what the list shows. */
  search?: string;
  area?: Area;
};
export type AuditEntry = AuditEvent & { name: string; text: string };

const BATCH = 1000;

/**
 * Matching events, latest first. The database only holds keys, while people
 * search for the words they see. So the texts are searched, one batch at a time.
 */
export async function* auditEvents(
  { search = "", area }: AuditFilter,
  i18n: I18n,
  after?: string,
): AsyncGenerator<AuditEntry> {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  let cursor = after;
  for (;;) {
    const events = await db.auditEvent.findMany({
      where: area && {
        OR: AREAS[area].map((start) => ({ action: { startsWith: start } })),
      },
      orderBy: [{ at: "desc" }, { id: "desc" }],
      take: BATCH,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    for (const event of events) {
      const name = actorName(event.actor, i18n);
      const text = auditText(event, i18n);
      const shown = `${name} ${text}`.toLowerCase();
      if (words.every((word) => shown.includes(word)))
        yield { ...event, name, text };
    }
    if (events.length < BATCH) return;
    cursor = events.at(-1)!.id;
  }
}
