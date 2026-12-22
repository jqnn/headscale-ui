import { redirect } from "next/navigation";

import { homeOf } from "~/lib/home";
import { getViewer } from "~/server/auth/session";

// Depends on sign-in, so it must never be generated at build time.
export const dynamic = "force-dynamic";

export default async function Home() {
  const viewer = await getViewer();
  redirect(viewer ? homeOf(viewer.role) : "/login");
}
