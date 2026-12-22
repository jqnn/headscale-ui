import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { env } from "~/env";
import { getViewer, isSetUp } from "~/server/auth/session";
import { getConnection } from "~/server/settings";
import { SetupForm } from "./setup-form";

export const metadata: Metadata = { title: "Einrichten" };

export default async function SetupPage() {
  const [viewer, done, connection] = await Promise.all([
    getViewer(),
    isSetUp(),
    getConnection(),
  ]);
  if (done && !viewer) redirect("/anmelden");
  if (done && (connection !== null || viewer?.role !== "admin"))
    redirect("/geraete");
  return (
    <SetupForm step={done ? "connect" : "account"} dataDir={env.DATA_DIR} />
  );
}
