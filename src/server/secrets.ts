import "server-only";

import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomInt,
} from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

import { env } from "~/env";

const keyFile = () => join(env.DATA_DIR, "secret.key");
const codeFile = () => join(env.DATA_DIR, "setup-code");

let cachedKey: Buffer | undefined;

function key(): Buffer {
  if (cachedKey) return cachedKey;
  mkdirSync(env.DATA_DIR, { recursive: true, mode: 0o700 });
  if (!existsSync(keyFile())) {
    try {
      // "wx": Startet die Oberfläche doppelt, gewinnt genau eine Datei.
      writeFileSync(keyFile(), randomBytes(32).toString("base64"), {
        mode: 0o600,
        flag: "wx",
      });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    }
  }
  cachedKey = Buffer.from(readFileSync(keyFile(), "utf8").trim(), "base64");
  if (cachedKey.length !== 32)
    throw new Error(`${keyFile()} ist beschädigt (32 Byte erwartet).`);
  return cachedKey;
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

export function decrypt(sealed: string): string {
  const raw = Buffer.from(sealed, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([
    decipher.update(raw.subarray(28)),
    decipher.final(),
  ]).toString("utf8");
}

/**
 * Code für die Ersteinrichtung. Ohne ihn könnte jeder, der die frisch
 * gestartete Oberfläche zuerst findet, das Admin-Konto anlegen.
 */
export function setupCode(): string {
  mkdirSync(env.DATA_DIR, { recursive: true, mode: 0o700 });
  if (!existsSync(codeFile())) {
    const code = Array.from({ length: 8 }, () => randomInt(10)).join("");
    writeFileSync(codeFile(), code, { mode: 0o600 });
  }
  return readFileSync(codeFile(), "utf8").trim();
}

export function clearSetupCode() {
  rmSync(codeFile(), { force: true });
}
