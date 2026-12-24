import { redirect } from "next/navigation";

import { VersionProvider } from "~/components/app/footer";
import { MemberShell, Shell } from "~/components/app/shell";
import { roleCan } from "~/lib/roles";
import { getViewer, isSetUp } from "~/server/auth/session";
import { getConnection } from "~/server/settings";
import { uiVersion } from "~/server/version";

// Depends on sign-in and database, so it must never be generated at build time.
export const dynamic = "force-dynamic";

/** Members only see this page, for everyone else it is one of many. */
export default async function StartLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const viewer = await getViewer();
  if (!viewer) redirect((await isSetUp()) ? "/login" : "/setup");
  const member = !roleCan(viewer.role, "read");
  if (!member && !(await getConnection())) redirect("/setup");
  const Frame = member ? MemberShell : Shell;
  return (
    <VersionProvider version={uiVersion()}>
      <Frame viewer={viewer}>{children}</Frame>
    </VersionProvider>
  );
}
