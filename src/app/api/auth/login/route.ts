import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import * as client from "openid-client";

import {
  configure,
  FLOW_COOKIE,
  redirectUri,
  ssoCredentials,
} from "~/server/auth/oidc";
import { appUrl } from "~/server/auth/session";

export async function GET() {
  const base = await appUrl();
  const credentials = await ssoCredentials();
  if (!credentials)
    return NextResponse.redirect(`${base}/login?error=ssoDisabled`);
  try {
    const config = await configure(credentials);
    const verifier = client.randomPKCECodeVerifier();
    const [state, nonce] = [client.randomState(), client.randomNonce()];
    const url = client.buildAuthorizationUrl(config, {
      redirect_uri: await redirectUri(),
      scope: "openid profile email",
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
        path: "/api/auth",
        maxAge: 600,
      },
    );
    return NextResponse.redirect(url);
  } catch (error) {
    console.error("OIDC sign-in not possible:", error);
    return NextResponse.redirect(`${base}/login?error=ssoRejected`);
  }
}
