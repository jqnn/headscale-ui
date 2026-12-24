/**
 * Starts the interface: the finished package in the image, otherwise "next start".
 * Next cannot do some things itself, which happen here around its server:
 * HTTPS, the address of the remote end, JSON log lines and a base path.
 */
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, watchFile } from "node:fs";
import http from "node:http";
import https from "node:https";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { format, stripVTControlCharacters } from "node:util";

import { apply } from "./base-path.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const packaged = existsSync(join(root, "server.js"));
if (!packaged && existsSync(join(root, ".env")))
  process.loadEnvFile(join(root, ".env"));

const { TLS_CERT_FILE, TLS_KEY_FILE, LOG_FORMAT } = process.env;
const base = process.env.BASE_PATH ?? "";

if (LOG_FORMAT === "json") jsonConsole();
try {
  if (base && !/^(\/[A-Za-z0-9._~-]+)+$/.test(base))
    throw new Error("BASE_PATH must look like /admin");
  if (!TLS_CERT_FILE !== !TLS_KEY_FILE)
    throw new Error("HTTPS needs both TLS_CERT_FILE and TLS_KEY_FILE");
  if (packaged) {
    migrate();
    apply(root, base);
  }
  wrapServer();
} catch (error) {
  console.error(/** @type {Error} */ (error).message);
  process.exit(1);
}

if (packaged) {
  // Path as a variable: this file only exists in the finished package.
  const server = join(root, "server.js");
  await import(server);
} else {
  process.argv.splice(2, Infinity, "start");
  await import("next/dist/bin/next");
}

/** Brings the database up to date with this version. */
function migrate() {
  const prisma = "/migrate/node_modules/prisma/build/index.js";
  if (!existsSync(prisma)) return;
  const { status, stdout, stderr } = spawnSync(
    process.execPath,
    [prisma, "migrate", "deploy", "--schema", "prisma/schema.prisma"],
    { cwd: root, encoding: "utf8" },
  );
  if (status !== 0)
    throw new Error(`Database migration failed:\n${stdout}${stderr}`);
  const done = stdout.trim().split("\n").at(-1);
  if (done) console.log(done);
}

/** Next creates exactly one server; here it gets one with extras. */
function wrapServer() {
  const createServer = http.createServer;
  const peer = `x-hsui-peer-${randomBytes(12).toString("hex")}`;
  process.env.HSUI_PEER_HEADER = peer;

  /**
   * @param {http.RequestListener} next
   * @returns {http.RequestListener}
   */
  const wrap = (next) => (req, res) => {
    req.headers[peer] = req.socket.remoteAddress ?? "";
    if (base) {
      const [path] = (req.url ?? "/").split("?");
      if (path === "/") {
        res.writeHead(307, { location: base }).end();
        return;
      }
      // Health checks are sent by callers that do not know the base path.
      if (path === "/api/health") req.url = base + req.url;
    }
    next(req, res);
  };

  // @ts-expect-error: Next only calls the form with two arguments.
  http.createServer = (
    /** @type {http.ServerOptions} */ options,
    /** @type {http.RequestListener} */ listener,
  ) => {
    http.createServer = createServer;
    if (!TLS_CERT_FILE || !TLS_KEY_FILE)
      return createServer(options, wrap(listener));
    const read = () => ({
      cert: readFileSync(TLS_CERT_FILE),
      key: readFileSync(TLS_KEY_FILE),
    });
    const server = https.createServer(
      { ...options, ...read() },
      wrap(listener),
    );
    // Certificates expire and are replaced without anyone restarting.
    for (const file of [TLS_CERT_FILE, TLS_KEY_FILE])
      watchFile(file, { interval: 30_000, persistent: false }, () => {
        try {
          server.setSecureContext(read());
          console.log("Reloaded the TLS certificate");
        } catch (error) {
          console.error("Could not reload the TLS certificate:", error);
        }
      });
    return server;
  };
}

/** Next and libraries then also write one JSON line per message. */
function jsonConsole() {
  /**
   * @param {string} level
   * @param {NodeJS.WriteStream} stream
   */
  const writer =
    (level, stream) =>
    /** @param {unknown[]} args */
    (...args) => {
      const message = stripVTControlCharacters(format(...args)).trim();
      if (message)
        stream.write(
          JSON.stringify({
            time: new Date().toISOString(),
            level,
            component: "server",
            message,
          }) + "\n",
        );
    };
  console.log = console.info = writer("info", process.stdout);
  console.debug = writer("debug", process.stdout);
  console.warn = writer("warn", process.stderr);
  console.error = writer("error", process.stderr);
}
