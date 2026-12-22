import { expect, it, mock } from "bun:test";

void mock.module("~/env", () => ({ env: {} }));
void mock.module("~/server/db", () => ({ db: {} }));
void mock.module("~/server/settings", () => ({ getSetting: () => null }));
void mock.module("~/server/auth/session", () => ({ appUrl: () => "" }));
void mock.module("~/i18n/server", () => ({ getI18n: () => null }));

const { admits } = await import("./oidc");

it("only lets in those whom Headscale lets in as well", () => {
  const none = { domains: [], emails: [], groups: [] };
  expect(admits(none, null, undefined)).toBe(true);

  const domain = { ...none, domains: ["Heim.test"] };
  expect(admits(domain, "mira@heim.test", [])).toBe(true);
  expect(admits(domain, "mira@heim.test.boese.test", [])).toBe(false);
  expect(admits(domain, "heim.test@boese.test", [])).toBe(false);
  expect(admits(domain, null, [])).toBe(false);

  // Every list that is not empty must match.
  const both = { ...domain, groups: ["netz"] };
  expect(admits(both, "mira@heim.test", ["netz", "leute"])).toBe(true);
  expect(admits(both, "mira@heim.test", ["leute"])).toBe(false);
  expect(admits(both, "mira@heim.test", undefined)).toBe(false);

  const emails = { ...none, emails: ["Mira@heim.test"] };
  expect(admits(emails, "mira@heim.test", [])).toBe(true);
  expect(admits(emails, "theo@heim.test", [])).toBe(false);
});
