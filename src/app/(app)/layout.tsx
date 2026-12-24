import { redirect } from "next/navigation";

import { VersionProvider } from "~/components/app/footer";
import { Shell } from "~/components/app/shell";
import { roleCan } from "~/lib/roles";
import { getViewer, isSetUp } from "~/server/auth/session";
import { getConnection } from "~/server/settings";
import { uiVersion } from "~/server/version";
import { api, HydrateClient } from "~/trpc/server";

// Depends on sign-in and database, so it must never be generated at build time.
export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const viewer = await getViewer();
  if (!viewer) redirect((await isSetUp()) ? "/login" : "/setup");
  if (!roleCan(viewer.role, "read")) redirect("/start");
  if (!(await getConnection())) redirect("/setup");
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
      <VersionProvider version={uiVersion()}>
        <Shell viewer={viewer}>{children}</Shell>
      </VersionProvider>
    </HydrateClient>
  );
}
