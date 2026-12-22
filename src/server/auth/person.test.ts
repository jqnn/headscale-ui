import { describe, expect, it, mock } from "bun:test";

import type { HsUser } from "~/lib/headscale-types";

void mock.module("~/env", () => ({ env: {} }));
void mock.module("~/server/db", () => ({ db: {} }));
void mock.module("~/server/headscale", () => ({ headscale: () => null }));
void mock.module("~/i18n/server", () => ({ getI18n: () => null }));

const { linkedPerson, matchPerson } = await import("./person");

const user = (id: string, over: Partial<HsUser> = {}): HsUser => ({
  id,
  name: `u${id}`,
  displayName: "",
  email: "",
  provider: "local",
  providerId: "",
  avatar: null,
  created: "2026-12-01T10:00:00.123456789Z",
  ...over,
});

describe("matchPerson", () => {
  it("first takes the sign-in with the same provider", () => {
    const users = [
      user("1", { email: "mira@heim.test" }),
      user("2", { providerId: "https://id.test/42", email: "alt@heim.test" }),
    ];
    const of = (subject: string | null, email: string | null) =>
      matchPerson({ subject, email }, users)?.id;
    expect(of("https://id.test 42", "mira@heim.test")).toBe("2");
    expect(of("https://id.test/ 42", null)).toBe("2");
    expect(of("https://id.test 43", "mira@heim.test")).toBe("1");
    expect(of(null, null)).toBeUndefined();
  });
  it("does not guess if the email address occurs more than once", () => {
    const twice = [
      user("1", { email: "mira@heim.test" }),
      user("2", { email: "Mira@heim.test" }),
    ];
    expect(
      matchPerson({ subject: null, email: "mira@heim.test" }, twice),
    ).toBeNull();
    // People without an address never match an account without one.
    expect(matchPerson({ subject: null, email: "" }, [user("3")])).toBeNull();
  });
});

describe("linkedPerson", () => {
  const link = { personId: "1", subject: null, email: null };
  it("recognizes a reused number by its time", () => {
    const personCreated = new Date("2026-12-01T10:00:00Z");
    expect(linkedPerson({ ...link, personCreated }, [user("1")])?.id).toBe("1");
    expect(
      linkedPerson({ ...link, personCreated }, [
        user("1", { created: "2026-12-02T10:00:00Z" }),
      ]),
    ).toBeNull();
    expect(
      linkedPerson({ ...link, personCreated: null }, [user("1")]),
    ).toBeNull();
  });
});
