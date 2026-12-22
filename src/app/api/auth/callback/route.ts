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
    NextResponse.redirect(`${base}/anmelden?fehler=${code}`);
  const jar = await cookies();
  const flow = jar.get(FLOW_COOKIE)?.value;
  jar.delete({ name: FLOW_COOKIE, path: "/api/auth" });
  const credentials = await ssoCredentials();
  if (!flow || !credentials) return fail("abgelaufen");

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
    if (!claims) return fail("anbieter");
    let profile: Record<string, unknown> = claims;
    if (!profile.email && config.serverMetadata().userinfo_endpoint)
      profile = await client.fetchUserInfo(
        config,
        tokens.access_token,
        claims.sub,
      );
    // Nur ein ausdrückliches "nicht bestätigt" sperrt aus: Manche Anbieter
    // schicken die Angabe gar nicht.
    if (profile.email_verified === false) return fail("unbestaetigt");
    if (typeof profile.email === "string") email = profile.email.toLowerCase();
  } catch (error) {
    console.error("OIDC-Rückmeldung abgelehnt:", error);
    return fail("anbieter");
  }

  // Konten legt nur ein Admin an. Wer kein Konto hat, kommt nicht hinein.
  const account = email
    ? await db.account.findUnique({ where: { email } })
    : null;
  if (!account) return fail("unbekannt");
  await createSession(account.id);
  await audit(account.username, "login", undefined, "Identity Provider");
  return NextResponse.redirect(`${base}/geraete`);
}
