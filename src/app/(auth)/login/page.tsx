import { redirect } from "next/navigation";

import { getI18n, titled } from "~/i18n/server";
import { ssoCredentials } from "~/server/auth/oidc";
import { getViewer, isSetUp } from "~/server/auth/session";
import { LoginForm } from "./login-form";

export const generateMetadata = titled("login.title");

/** Reasons from `api/auth`, each with its own text under `errors`. */
const ERRORS = [
  "ssoDisabled",
  "ssoRejected",
  "ssoExpired",
  "emailUnverified",
  "noAccount",
  "ssoDenied",
] as const;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  if (!(await isSetUp())) redirect("/setup");
  if (await getViewer()) redirect("/");
  const { error: code } = await searchParams;
  const { t } = await getI18n();
  const error = ERRORS.find((e) => e === code);
  return (
    <LoginForm
      sso={(await ssoCredentials()) !== null}
      error={error ? t(`errors.${error}`) : null}
    />
  );
}
