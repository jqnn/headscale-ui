import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { ssoCredentials } from "~/server/auth/oidc";
import { getViewer, isSetUp } from "~/server/auth/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Anmelden" };

const ERRORS: Record<string, string> = {
  aus: "Die Anmeldung über den Identity Provider ist nicht eingerichtet.",
  anbieter:
    "Der Identity Provider hat die Anmeldung nicht bestätigt. Versuche es noch einmal.",
  abgelaufen: "Die Anmeldung hat zu lange gedauert. Versuche es noch einmal.",
  unbestaetigt:
    "Deine E-Mail-Adresse ist beim Identity Provider nicht bestätigt.",
  unbekannt:
    "Für deine E-Mail-Adresse gibt es hier kein Konto. Bitte einen Admin, eins anzulegen.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ fehler?: string }>;
}) {
  if (!(await isSetUp())) redirect("/einrichten");
  if (await getViewer()) redirect("/geraete");
  const { fehler } = await searchParams;
  return (
    <LoginForm
      sso={(await ssoCredentials()) !== null}
      error={fehler ? (ERRORS[fehler] ?? null) : null}
    />
  );
}
