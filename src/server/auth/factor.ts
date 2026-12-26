import "server-only";

import {
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";

import type { Account } from "../../../generated/prisma/client";
import { db } from "~/server/db";
import { decrypt, encrypt } from "~/server/secrets";

/**
 * The second factor: a code from an app on the phone (TOTP, RFC 6238), or one
 * of the recovery codes that are only valid once.
 */

/** What all apps support without asking. */
const SECONDS = 30;
const DIGITS = 6;
/** Clocks are never quite right. */
const TOLERANCE = 1;

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** 160 bits, in the notation that people can type into their app. */
export const newSecret = () =>
  Array.from(randomBytes(32), (byte) => BASE32[byte % 32]).join("");

function bytesOf(secret: string): Buffer {
  const bits = [...secret]
    .map((c) => BASE32.indexOf(c).toString(2).padStart(5, "0"))
    .join("");
  return Buffer.from(
    bits.match(/.{8}/g)!.map((byte) => Number.parseInt(byte, 2)),
  );
}

export function codeAt(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac("sha1", bytesOf(secret)).update(counter).digest();
  const at = mac[19]! & 0xf;
  const number = (mac.readUInt32BE(at) & 0x7fffffff) % 10 ** DIGITS;
  return String(number).padStart(DIGITS, "0");
}

function same(a: string, b: string) {
  const [one, other] = [Buffer.from(a), Buffer.from(b)];
  return one.length === other.length && timingSafeEqual(one, other);
}

/** The time step a code belongs to. Null if it is wrong or was used before. */
export function stepOf(
  secret: string,
  code: string,
  last: number | null,
  now = Date.now(),
): number | null {
  const current = Math.floor(now / 1000 / SECONDS);
  for (let step = current - TOLERANCE; step <= current + TOLERANCE; step++)
    if (step > (last ?? 0) && same(codeAt(secret, step), code)) return step;
  return null;
}

/** For the QR code. The app shows whose code it is and where it is for. */
export const factorUri = (secret: string, username: string, host: string) =>
  `otpauth://totp/${encodeURIComponent(`Headscale:${username}@${host}`)}?${new URLSearchParams({ secret, issuer: "Headscale" }).toString()}`;

const RECOVERY_CODES = 10;
/** Without characters that look alike. */
const LETTERS = "abcdefghjkmnpqrstuvwxyz23456789";
const newRecoveryCodes = () =>
  Array.from({ length: RECOVERY_CODES }, () => {
    const code = Array.from({ length: 10 }, () => LETTERS[randomInt(31)]);
    return `${code.slice(0, 5).join("")}-${code.slice(5).join("")}`;
  });

export const recoveryCodesOf = (account: Pick<Account, "recoveryCodes">) =>
  account.recoveryCodes
    ? (JSON.parse(decrypt(account.recoveryCodes)) as string[])
    : [];

/** Remembers a secret that only counts once a code from it was entered. */
export async function startFactor(account: Account): Promise<string> {
  const secret = newSecret();
  await db.account.update({
    where: { id: account.id },
    data: { totpSecret: encrypt(secret), totpStep: null, totpSince: null },
  });
  return secret;
}

/** Turns it on and returns the recovery codes, or null if the code is wrong. */
export async function confirmFactor(
  account: Account,
  code: string,
): Promise<string[] | null> {
  if (!account.totpSecret || account.totpSince) return null;
  const step = stepOf(decrypt(account.totpSecret), code, null);
  if (step === null) return null;
  const codes = newRecoveryCodes();
  await db.account.update({
    where: { id: account.id },
    data: {
      totpSince: new Date(),
      totpStep: step,
      recoveryCodes: encrypt(JSON.stringify(codes)),
    },
  });
  return codes;
}

export const NO_FACTOR = {
  totpSecret: null,
  totpSince: null,
  totpStep: null,
  recoveryCodes: null,
};

/** Accepts every code only once, even if two requests come at the same time. */
export async function acceptCode(
  account: Account,
  entered: string,
): Promise<boolean> {
  if (!account.totpSecret || !account.totpSince) return false;
  const code = entered.toLowerCase().replace(/[^a-z0-9]/g, "");
  const step = stepOf(decrypt(account.totpSecret), code, account.totpStep);
  if (step !== null) {
    const { count } = await db.account.updateMany({
      where: { id: account.id, totpStep: account.totpStep },
      data: { totpStep: step },
    });
    return count === 1;
  }
  const codes = recoveryCodesOf(account);
  const left = codes.filter((c) => !same(c.replace("-", ""), code));
  if (left.length === codes.length) return false;
  const { count } = await db.account.updateMany({
    where: { id: account.id, recoveryCodes: account.recoveryCodes },
    data: { recoveryCodes: encrypt(JSON.stringify(left)) },
  });
  return count === 1;
}
