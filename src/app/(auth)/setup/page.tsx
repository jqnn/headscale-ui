import { redirect } from "next/navigation";

import { titled } from "~/i18n/server";
import { env } from "~/env";
import { roleCan } from "~/lib/roles";
import { getViewer, isSetUp } from "~/server/auth/session";
import { getConnection } from "~/server/settings";
import { SetupForm } from "./setup-form";

export const generateMetadata = titled("setup.title");

export default async function SetupPage() {
  const [viewer, done, connection] = await Promise.all([
    getViewer(),
    isSetUp(),
    getConnection(),
  ]);
  if (done && !viewer) redirect("/login");
  if (
    done &&
    (connection !== null || !viewer || !roleCan(viewer.role, "admin"))
  )
    redirect("/");
  return (
    <SetupForm step={done ? "connect" : "account"} dataDir={env.DATA_DIR} />
  );
}
