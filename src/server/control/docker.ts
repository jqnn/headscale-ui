import "server-only";

import { request } from "node:http";

/** Kleiner Client für die paar Docker-Aufrufe, die wir brauchen. */
export function docker(socketPath: string, container: string) {
  const call = (
    method: string,
    path: string,
    body?: unknown,
    timeoutMs = 60_000,
  ) =>
    new Promise<{ status: number; body: Buffer }>((resolve, reject) => {
      const payload = body === undefined ? undefined : JSON.stringify(body);
      const req = request(
        {
          socketPath,
          method,
          path,
          headers: payload
            ? {
                "Content-Type": "application/json",
                "Content-Length": Buffer.byteLength(payload),
              }
            : {},
          timeout: timeoutMs,
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (c: Buffer) => chunks.push(c));
          res.on("end", () =>
            resolve({
              status: res.statusCode ?? 0,
              body: Buffer.concat(chunks),
            }),
          );
          res.on("error", reject);
        },
      );
      req.on("timeout", () =>
        req.destroy(new Error("Docker antwortet nicht rechtzeitig.")),
      );
      req.on("error", (error: NodeJS.ErrnoException) =>
        reject(
          new Error(
            error.code === "EACCES"
              ? `Kein Zugriff auf ${socketPath}. Der Benutzer der Oberfläche braucht Rechte auf den Docker-Socket.`
              : error.code === "ENOENT" || error.code === "ECONNREFUSED"
                ? `Der Docker-Socket ${socketPath} ist nicht erreichbar.`
                : error.message,
          ),
        ),
      );
      req.end(payload);
    });

  const name = encodeURIComponent(container);
  const ok = (r: { status: number; body: Buffer }) => {
    if (r.status < 400) return r.body;
    let message = r.body.toString("utf8");
    try {
      message = (JSON.parse(message) as { message: string }).message;
    } catch {
      // Antwort war kein JSON, dann eben den Text zeigen.
    }
    throw new Error(
      r.status === 404
        ? `Docker kennt keinen Container namens ${container}.`
        : `Docker: ${message}`,
    );
  };

  return {
    async restart() {
      ok(await call("POST", `/containers/${name}/restart?t=10`));
    },
    async exec(cmd: string[]): Promise<{ code: number; output: string }> {
      const created = ok(
        await call("POST", `/containers/${name}/exec`, {
          AttachStdout: true,
          AttachStderr: true,
          Tty: true,
          Cmd: cmd,
        }),
      );
      const { Id } = JSON.parse(created.toString()) as { Id: string };
      const output = ok(
        await call("POST", `/exec/${Id}/start`, { Detach: false, Tty: true }),
      ).toString("utf8");
      const info = JSON.parse(
        ok(await call("GET", `/exec/${Id}/json`)).toString(),
      ) as { ExitCode: number };
      return { code: info.ExitCode, output };
    },
    async logs(tail = 60): Promise<string> {
      return demux(
        ok(
          await call(
            "GET",
            `/containers/${name}/logs?stdout=1&stderr=1&tail=${tail}`,
          ),
        ),
      );
    },
  };
}

/**
 * Ohne TTY stellt Docker jedem Block 8 Byte voran: Kanal (0-2), drei Nullen,
 * Länge. Mit TTY kommt der Text unverändert.
 */
export function demux(raw: Buffer): string {
  const parts: Buffer[] = [];
  let at = 0;
  while (at + 8 <= raw.length) {
    const isHeader =
      raw[at]! <= 2 &&
      raw[at + 1] === 0 &&
      raw[at + 2] === 0 &&
      raw[at + 3] === 0;
    if (!isHeader) return raw.toString("utf8");
    const size = raw.readUInt32BE(at + 4);
    parts.push(raw.subarray(at + 8, at + 8 + size));
    at += 8 + size;
  }
  return Buffer.concat(parts).toString("utf8");
}
