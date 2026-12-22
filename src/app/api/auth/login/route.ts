import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import * as client from "openid-client";

import { basePath } from "~/lib/base-path";
import {
  configure,
  DEFAULT_SCOPE,
  FLOW_COOKIE,
  redirectUri,
  ssoCredentials,
} from "~/server/auth/oidc";
import { appUrl } from "~/server/auth/session";
import { log } from "~/server/log";
import { getSetting } from "~/server/settings";

export async function GET() {
  const base = await appUrl();
  const sso = await getSetting("sso");
  const credentials = await ssoCredentials(sso);
  if (!credentials)
    return NextResponse.redirect(`${base}/login?error=ssoDisabled`);
  try {
    const config = await configure(credentials, sso);
    const verifier = client.randomPKCECodeVerifier();
    const [state, nonce] = [client.randomState(), client.randomNonce()];
    const url = client.buildAuthorizationUrl(config, {
      ...sso?.params,
      redirect_uri: await redirectUri(),
      scope: sso?.scope?.trim() || DEFAULT_SCOPE,
      code_challenge: await client.calculatePKCECodeChallenge(verifier),
      code_challenge_method: "S256",
      state,
      nonce,
    });
    (await cookies()).set(
      FLOW_COOKIE,
      JSON.stringify({ verifier, state, nonce }),
      {
        httpOnly: true,
        sameSite: "lax",
        secure: base.startsWith("https://"),
        path: `${basePath}/api/auth`,
        maxAge: 600,
      },
    );
    return NextResponse.redirect(url);
  } catch (error) {
    log.error("auth", "sign-in with provider not possible", { error });
    return NextResponse.redirect(`${base}/login?error=ssoRejected`);
  }
}
