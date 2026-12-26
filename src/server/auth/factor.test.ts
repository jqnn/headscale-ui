import { describe, expect, it, mock } from "bun:test";

void mock.module("~/env", () => ({ env: {} }));
void mock.module("~/server/db", () => ({ db: {} }));

const { codeAt, factorUri, newSecret, stepOf } = await import("./factor");

/** "12345678901234567890", the secret from the RFC. */
const SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";

describe("codes from the app", () => {
  it("match the test values of RFC 6238", () => {
    for (const [seconds, code] of [
      [59, "287082"],
      [1111111109, "081804"],
      [1111111111, "050471"],
      [1234567890, "005924"],
      [2000000000, "279037"],
      [20000000000, "353130"],
    ] as const)
      expect(codeAt(SECRET, Math.floor(seconds / 30))).toBe(code);
  });

  it("may be half a minute early or late, but not more", () => {
    const now = 1_800_000_000_000;
    const step = now / 30_000;
    for (const [offset, valid] of [
      [-2, false],
      [-1, true],
      [0, true],
      [1, true],
      [2, false],
    ] as const)
      expect(stepOf(SECRET, codeAt(SECRET, step + offset), null, now)).toBe(
        valid ? step + offset : null,
      );
    expect(stepOf(SECRET, "", null, now)).toBeNull();
    expect(stepOf(SECRET, "12345", null, now)).toBeNull();
    // Six characters as well, but more bytes.
    expect(
      stepOf(SECRET, "\uff11\uff12\uff13\uff14\uff15\uff16", null, now),
    ).toBeNull();
  });

  it("only work once", () => {
    const now = 1_800_000_000_000;
    const step = now / 30_000;
    const code = codeAt(SECRET, step);
    expect(stepOf(SECRET, code, step - 1, now)).toBe(step);
    expect(stepOf(SECRET, code, step, now)).toBeNull();
    expect(stepOf(SECRET, codeAt(SECRET, step - 1), step, now)).toBeNull();
  });

  it("get a new secret every time, which fits into the QR code", () => {
    const secret = newSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(newSecret()).not.toBe(secret);
    expect(factorUri("ABC", "mira", "vpn.heim.test:3000")).toBe(
      "otpauth://totp/Headscale%3Amira%40vpn.heim.test%3A3000?secret=ABC&issuer=Headscale",
    );
  });
});
