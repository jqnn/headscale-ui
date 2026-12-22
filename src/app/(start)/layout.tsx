import { redirect } from "next/navigation";

import { MemberShell, Shell } from "~/components/app/shell";
import { roleCan } from "~/lib/roles";
import { getViewer, isSetUp } from "~/server/auth/session";
import { getConnection } from "~/server/settings";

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
  if (!roleCan(viewer.role, "read"))
    return <MemberShell viewer={viewer}>{children}</MemberShell>;
  if (!(await getConnection())) redirect("/setup");
  return <Shell viewer={viewer}>{children}</Shell>;
}
