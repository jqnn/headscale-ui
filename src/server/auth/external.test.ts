import { afterEach, describe, expect, it, mock } from "bun:test";

const env: Record<string, unknown> = {
  PROXY_AUTH_HEADER: "Remote-User",
  PROXY_AUTH_TRUSTED: ["10.0.0.0/8", "::1/128"],
  PROXY_AUTH_EMAIL_HEADER: "Remote-Email",
  PROXY_AUTH_NAME_HEADER: "Remote-Name",
  PROXY_AUTH_PICTURE_HEADER: "Remote-Picture",
};
void mock.module("~/env", () => ({ env }));
void mock.module("~/server/log", () => ({
  log: { info: () => undefined, warn: () => undefined },
}));

const { claim, fromClaims, fromProxy, isTrusted } = await import("./external");

describe("isTrusted", () => {
  const trusted = ["10.0.0.0/8", "::1/128"];
  it("only trusts the configured addresses", () => {
    expect(isTrusted("10.1.2.3", trusted)).toBe(true);
    expect(isTrusted("::ffff:10.1.2.3", trusted)).toBe(true);
    expect(isTrusted("::1", trusted)).toBe(true);
    expect(isTrusted("11.0.0.1", trusted)).toBe(false);
    expect(isTrusted("::ffff:11.0.0.1", trusted)).toBe(false);
    expect(isTrusted("fe80::1", trusted)).toBe(false);
  });
  it("trusts nobody without an address or without a list", () => {
    expect(isTrusted(null, trusted)).toBe(false);
    expect(isTrusted("quatsch", trusted)).toBe(false);
    expect(isTrusted("10.1.2.3", [])).toBe(false);
    expect(isTrusted("10.1.2.3", ["quatsch"])).toBe(false);
  });
});

describe("fromProxy", () => {
  process.env.HSUI_PEER_HEADER = "x-peer-test";
  afterEach(() => {
    delete env.PROXY_AUTH_ROLE_HEADER;
    delete env.PROXY_AUTH_GROUPS_HEADER;
  });
  const ask = (headers: Record<string, string>, peer = "10.0.0.9") =>
    fromProxy(new Headers({ "x-peer-test": peer, ...headers }));

  it("reads name, address and picture", () => {
    expect(
      ask({
        "Remote-User": "mira",
        "Remote-Email": "Mira@Heim.test",
        "Remote-Name": Buffer.from("Mira Müller").toString("latin1"),
        "Remote-Picture": "javascript:alert(1)",
      }),
    ).toEqual({
      issuer: "proxy",
      id: "mira",
      username: "mira",
      email: "mira@heim.test",
      name: "Mira Müller",
      picture: null,
    });
    expect(ask({ "Remote-User": "Mira@Heim.test" })?.email).toBe(
      "mira@heim.test",
    );
  });
  it("ignores unknown senders and empty headers", () => {
    expect(ask({ "Remote-User": "mira" }, "192.168.0.1")).toBeNull();
    expect(ask({ "Remote-User": " " })).toBeNull();
    expect(ask({})).toBeNull();
    expect(fromProxy(new Headers({ "Remote-User": "mira" }))).toBeNull();
  });
  it("only takes groups if a header is configured for them", () => {
    const headers = { "Remote-User": "mira", "Remote-Groups": "leute, admin" };
    expect(ask(headers)).not.toHaveProperty("groups");
    env.PROXY_AUTH_GROUPS_HEADER = "Remote-Groups";
    expect(ask(headers)?.groups).toEqual(["leute", "admin"]);
    expect(ask({ "Remote-User": "mira" })?.groups).toBeNull();
  });
  it("only takes a role if a header is configured for it", () => {
    const headers = { "Remote-User": "mira", "Remote-Groups": "leute,admin" };
    expect(ask(headers)).not.toHaveProperty("role");
    env.PROXY_AUTH_ROLE_HEADER = "Remote-Groups";
    expect(ask(headers)?.role).toBe("admin");
    expect(ask({ "Remote-User": "mira" })?.role).toBeNull();
  });
});

describe("claims of a provider", () => {
  it("also finds nested claims", () => {
    expect(claim({ groups: ["a"] }, "groups")).toEqual(["a"]);
    expect(claim({ app: { roles: ["a"] } }, "app.roles")).toEqual(["a"]);
    expect(claim({ "https://x.test/r": 1 }, "https://x.test/r")).toBe(1);
    expect(claim({ app: null }, "app.roles")).toBeUndefined();
  });
  it("turns them into an account", () => {
    expect(
      fromClaims(
        {
          sub: "42",
          email: "Mira@Heim.test",
          name: "Mira",
          picture: "https://x.test/m.png",
          groups: ["viewer"],
        },
        "https://id.test",
        "groups",
      ),
    ).toEqual({
      issuer: "https://id.test",
      id: "42",
      username: "mira",
      email: "mira@heim.test",
      name: "Mira",
      picture: "https://x.test/m.png",
      role: "viewer",
      groups: ["viewer"],
    });
    expect(fromClaims({ email: "a@b.test" }, "x", undefined)).toBeNull();
  });
  it("reads groups in every usual form", () => {
    const groups = (claims: object, name?: string) =>
      fromClaims({ sub: "42", ...claims }, "x", undefined, name)?.groups;
    expect(groups({ groups: ["family", " ", 7, "/admins"] })).toEqual([
      "family",
      "/admins",
    ]);
    expect(groups({ groups: "family" })).toEqual(["family"]);
    expect(groups({ groups: [] })).toEqual([]);
    expect(groups({ custom: { teams: ["a"] } }, "custom.teams")).toEqual(["a"]);
    // The provider says nothing about groups.
    expect(groups({})).toBeNull();
    expect(groups({ groups: { a: 1 } })).toBeNull();
  });
  it("trusts no address the provider has not verified", () => {
    expect(
      fromClaims(
        { sub: "42", email: "chef@heim.test", email_verified: false },
        "x",
        undefined,
      )?.email,
    ).toBeNull();
  });
});
