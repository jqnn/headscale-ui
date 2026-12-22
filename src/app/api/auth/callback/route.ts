import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import * as client from "openid-client";

import { audit } from "~/server/audit";
import {
  configure,
  FLOW_COOKIE,
  redirectUri,
  ssoCredentials,
} from "~/server/auth/oidc";
import { appUrl, createSession } from "~/server/auth/session";
import { db } from "~/server/db";

export async function GET(request: NextRequest) {
  const base = await appUrl();
  const fail = (code: string) =>
    NextResponse.redirect(`${base}/login?error=${code}`);
  const jar = await cookies();
  const flow = jar.get(FLOW_COOKIE)?.value;
  jar.delete({ name: FLOW_COOKIE, path: "/api/auth" });
  const credentials = await ssoCredentials();
  if (!flow || !credentials) return fail("ssoExpired");

  let email: string | undefined;
  try {
    const { verifier, state, nonce } = JSON.parse(flow) as Record<
      "verifier" | "state" | "nonce",
      string
    >;
    const config = await configure(credentials);
    const callback = new URL(await redirectUri());
    callback.search = request.nextUrl.search;
    const tokens = await client.authorizationCodeGrant(config, callback, {
      pkceCodeVerifier: verifier,
      expectedState: state,
      expectedNonce: nonce,
    });
    const claims = tokens.claims();
    if (!claims) return fail("ssoRejected");
    let profile: Record<string, unknown> = claims;
    if (!profile.email && config.serverMetadata().userinfo_endpoint)
      profile = await client.fetchUserInfo(
        config,
        tokens.access_token,
        claims.sub,
      );
    // Only an explicit "not verified" locks people out: some providers do not
    // send this claim at all.
    if (profile.email_verified === false) return fail("emailUnverified");
    if (typeof profile.email === "string") email = profile.email.toLowerCase();
  } catch (error) {
    console.error("OIDC callback rejected:", error);
    return fail("ssoRejected");
  }

  // Only an admin creates accounts. Without an account there is no way in.
  const account = email
    ? await db.account.findUnique({ where: { email } })
    : null;
  if (!account) return fail("noAccount");
  await createSession(account.id);
  await audit(account.username, "login", undefined, "Identity Provider");
  return NextResponse.redirect(`${base}/devices`);
}
