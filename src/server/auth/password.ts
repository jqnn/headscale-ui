import "server-only";

import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const N = 2 ** 16;
const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password.normalize("NFKC"),
      salt,
      64,
      { N, r: 8, p: 1, maxmem: 128 * N * 8 * 2 },
      (error, key) => (error ? reject(error) : resolve(key)),
    ),
  );

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `scrypt$${salt.toString("base64")}$${key.toString("base64")}`;
}

/**
 * Compares even without an account, so that the response time reveals nothing.
 */
export async function verifyPassword(
  password: string,
  stored: string | null | undefined,
): Promise<boolean> {
  const [, salt, key] = (stored ?? "").split("$");
  const expected = Buffer.from(key ?? "", "base64");
  const actual = await derive(
    password,
    salt ? Buffer.from(salt, "base64") : randomBytes(16),
  );
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
