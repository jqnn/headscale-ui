import { redirect } from "next/navigation";

import { Shell } from "~/components/app/shell";
import { getViewer, isSetUp } from "~/server/auth/session";
import { getConnection } from "~/server/settings";

// Hängt an Anmeldung und Datenbank, darf also nie beim Bauen entstehen.
export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const viewer = await getViewer();
  if (!viewer) redirect((await isSetUp()) ? "/anmelden" : "/einrichten");
  if (!(await getConnection())) redirect("/einrichten");
  return <Shell viewer={viewer}>{children}</Shell>;
}
