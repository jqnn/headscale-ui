/**
 * The way back for someone who has lost their password or second factor and can
 * ask no other admin. Sets a new password and turns the second factor off:
 *
 *   node server/reset-login.mjs <username>
 */
import { randomBytes, randomInt, scryptSync } from "node:crypto";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

import { databasePath } from "../prisma/path.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
if (!process.env.DATABASE_URL && existsSync(join(root, ".env")))
  process.loadEnvFile(join(root, ".env"));

const username = process.argv[2];
const db = new DatabaseSync(databasePath(process.env.DATABASE_URL));
db.exec("PRAGMA busy_timeout = 5000");
const accounts = db.prepare("SELECT id, username, role FROM Account").all();
const account = accounts.find((a) => a.username === username);
if (!account) {
  console.error("Usage: node server/reset-login.mjs <username>");
  for (const a of accounts)
    console.error(`  ${String(a.username)} (${String(a.role)})`);
  process.exit(1);
}

const letters = "abcdefghjkmnpqrstuvwxyz23456789";
const password = Array.from({ length: 4 }, () =>
  Array.from({ length: 5 }, () => letters[randomInt(letters.length)]).join(""),
).join("-");
// The same as in src/server/auth/password.ts.
const N = 2 ** 16;
const salt = randomBytes(16);
const key = scryptSync(password, salt, 64, {
  N,
  r: 8,
  p: 1,
  maxmem: 128 * N * 8 * 2,
});
const id = String(account.id);
db.prepare(
  `UPDATE Account SET passwordHash = ?, totpSecret = NULL, totpSince = NULL,
   totpStep = NULL, recoveryCodes = NULL WHERE id = ?`,
).run(`scrypt$${salt.toString("base64")}$${key.toString("base64")}`, id);
// Whoever is still signed in with the old one has to start over.
db.prepare("UPDATE Session SET expiresAt = 0 WHERE accountId = ?").run(id);

console.log(`New password for ${username}: ${password}`);
console.log("The second factor is off. Change the password after signing in.");
