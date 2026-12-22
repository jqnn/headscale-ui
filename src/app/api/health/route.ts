export const dynamic = "force-dynamic";

/** Lebenszeichen der Oberfläche, z. B. für den Docker-Healthcheck. */
export function GET() {
  return Response.json({ status: "ok" });
}
