import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import * as client from "openid-client";

import { basePath } from "~/lib/base-path";
import { audit } from "~/server/audit";
import { claim, fromClaims } from "~/server/auth/external";
import { accountFor, findAccount } from "~/server/auth/identity";
import {
  admits,
  configure,
  FLOW_COOKIE,
  redirectUri,
  restrictions,
  ssoCredentials,
} from "~/server/auth/oidc";
import { appUrl, createSession } from "~/server/auth/session";
import { log } from "~/server/log";
import { getSetting, type Settings } from "~/server/settings";

export async function GET(request: NextRequest) {
  const base = await appUrl();
  const fail = (code: string) =>
    NextResponse.redirect(`${base}/login?error=${code}`);
  const jar = await cookies();
  const flow = jar.get(FLOW_COOKIE)?.value;
  jar.delete({ name: FLOW_COOKIE, path: `${basePath}/api/auth` });
  const sso = await getSetting("sso");
  const credentials = await ssoCredentials(sso);
  if (!flow || !sso || !credentials) return fail("ssoExpired");

  try {
    const { profile, idToken } = await finish(request, flow, sso, credentials);
    // Only an explicit "not verified" locks people out: some providers do not
    // send this claim at all.
    if (profile.email_verified === false) return fail("emailUnverified");
    const identity = fromClaims(profile, credentials.issuer, sso.roleClaim);
    if (!identity) return fail("ssoRejected");

    // Anyone an admin created personally may always sign in. For everyone else
    // it depends on whom Headscale lets into the network.
    const known = await findAccount(identity);
    if (!known || known.automatic) {
      const limits = await restrictions(sso);
      if (limits && !admits(limits, identity.email, claim(profile, "groups")))
        return fail("ssoDenied");
    }
    const account = await accountFor(identity, {
      create: sso.autoCreate ?? false,
      role: sso.defaultRole ?? "member",
      how: "Identity Provider",
    });
    if (!account) return fail("noAccount");
    await createSession(account.id, idToken);
    await audit(account.username, "login", undefined, "Identity Provider");
    return NextResponse.redirect(`${base}/`);
  } catch (error) {
    log.error("auth", "sign-in with provider rejected", { error });
    return fail("ssoRejected");
  }
}

/** Redeems the code and collects what the provider says about the person. */
async function finish(
  request: NextRequest,
  flow: string,
  sso: Settings["sso"],
  credentials: NonNullable<Awaited<ReturnType<typeof ssoCredentials>>>,
) {
  const { verifier, state, nonce } = JSON.parse(flow) as Record<
    "verifier" | "state" | "nonce",
    string
  >;
  const config = await configure(credentials, sso);
  const callback = new URL(await redirectUri());
  callback.search = request.nextUrl.search;
  const tokens = await client.authorizationCodeGrant(config, callback, {
    pkceCodeVerifier: verifier,
    expectedState: state,
    expectedNonce: nonce,
  });
  const claims = tokens.claims();
  if (!claims) throw new Error("no ID token");
  let profile: Record<string, unknown> = claims;
  const wanted = ["email", "name", "groups", sso.roleClaim ?? "email"];
  // Many providers put only the bare minimum into the ID token.
  if (
    wanted.some((name) => claim(claims, name) === undefined) &&
    config.serverMetadata().userinfo_endpoint
  ) {
    const more = await client
      .fetchUserInfo(config, tokens.access_token, claims.sub)
      .catch((error: unknown) => {
        log.warn("auth", "no user info from provider", { error });
        return {};
      });
    profile = { ...more, ...claims };
  }
  return { profile, idToken: tokens.id_token };
}
