export const dynamic = "force-dynamic";

/** Sign of life of the interface, e.g. for the Docker health check. */
export function GET() {
  return Response.json({ status: "ok" });
}
