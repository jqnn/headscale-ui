import { getI18n } from "~/i18n/server";
import { isArea, ITSELF } from "~/lib/audit-text";
import { csvRow } from "~/lib/csv";
import { roleCan } from "~/lib/roles";
import { auditEvents, type AuditEntry } from "~/server/audit";
import { getViewer } from "~/server/auth/session";

export const dynamic = "force-dynamic";

const COLUMNS = ["time", "actor", "action", "target", "detail", "text"];

const valuesOf = (event: AuditEntry) => [
  event.at.toISOString(),
  event.actor === ITSELF ? "headscale-ui" : event.actor,
  event.action,
  event.target ?? "",
  event.detail ?? "",
  event.text,
];

/** All matching actions as a file, for spreadsheets or other programs. */
export async function GET(request: Request) {
  const [viewer, i18n] = await Promise.all([getViewer(), getI18n()]);
  if (!viewer) return new Response("Unauthorized", { status: 401 });
  if (!roleCan(viewer.role, "audit"))
    return new Response("Forbidden", { status: 403 });

  const query = new URL(request.url).searchParams;
  const json = query.get("format") === "json";
  const area = query.get("area");
  const events = auditEvents(
    {
      search: query.get("search") ?? "",
      area: isArea(area) ? area : undefined,
    },
    i18n,
  );
  // Excel expects what the language uses for lists, and the mark in front so
  // that it reads umlauts correctly.
  const separator = i18n.locale === "de" ? ";" : ",";

  async function* lines() {
    if (!json) yield "\uFEFF" + csvRow(COLUMNS, separator);
    for await (const event of events)
      yield json
        ? JSON.stringify(
            Object.fromEntries(
              valuesOf(event).map((value, i) => [COLUMNS[i]!, value]),
            ),
          ) + "\n"
        : csvRow(valuesOf(event), separator);
  }
  const encoder = new TextEncoder();
  const rows = lines();
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { done, value } = await rows.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(value));
    },
    cancel: () => void rows.return(),
  });
  const name = `headscale-ui-${new Date().toISOString().slice(0, 10)}.${json ? "jsonl" : "csv"}`;
  return new Response(body, {
    headers: {
      "Content-Type": json
        ? "application/x-ndjson; charset=utf-8"
        : "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
