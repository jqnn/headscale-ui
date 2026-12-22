import { redirect } from "next/navigation";

import { Shell } from "~/components/app/shell";
import { getViewer, isSetUp } from "~/server/auth/session";
import { getConnection } from "~/server/settings";
import { api, HydrateClient } from "~/trpc/server";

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
  // Pages arrive with their content instead of fetching it once the app has
  // loaded. If Headscale does not answer right away, we continue without it,
  // and the browser asks again.
  await Promise.race([
    Promise.all([
      api.nodes.list.prefetch(),
      api.users.list.prefetch(),
      api.policy.get.prefetch(),
      api.config.get.prefetch(),
    ]),
    new Promise((resolve) => setTimeout(resolve, 500)),
  ]);
  return (
    <HydrateClient>
      <Shell viewer={viewer}>{children}</Shell>
    </HydrateClient>
  );
}
