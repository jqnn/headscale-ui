import "server-only";

import { request } from "node:http";

import { getI18n } from "~/i18n/server";

/** Small client for the few Docker calls we need. */
export function docker(socketPath: string, container: string) {
  const call = async (
    method: string,
    path: string,
    body?: unknown,
    timeoutMs = 60_000,
  ) => {
    const { t } = await getI18n();
    return new Promise<{ status: number; body: Buffer }>((resolve, reject) => {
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
        req.destroy(new Error(t("errors.dockerTimeout"))),
      );
      req.on("error", (error: NodeJS.ErrnoException) =>
        reject(
          new Error(
            error.code === "EACCES"
              ? t("errors.dockerAccess", { socketPath })
              : error.code === "ENOENT" || error.code === "ECONNREFUSED"
                ? t("errors.dockerSocket", { socketPath })
                : error.message,
          ),
        ),
      );
      req.end(payload);
    });
  };

  const name = encodeURIComponent(container);
  const ok = async (r: { status: number; body: Buffer }) => {
    if (r.status < 400) return r.body;
    let message = r.body.toString("utf8");
    try {
      message = (JSON.parse(message) as { message: string }).message;
    } catch {
      // The response was not JSON, so show the text instead.
    }
    throw new Error(
      r.status === 404
        ? (await getI18n()).t("errors.dockerContainer", { container })
        : `Docker: ${message}`,
    );
  };

  return {
    async restart() {
      await ok(await call("POST", `/containers/${name}/restart?t=10`));
    },
    async exec(cmd: string[]): Promise<{ code: number; output: string }> {
      const created = await ok(
        await call("POST", `/containers/${name}/exec`, {
          AttachStdout: true,
          AttachStderr: true,
          Tty: true,
          Cmd: cmd,
        }),
      );
      const { Id } = JSON.parse(created.toString()) as { Id: string };
      const output = await ok(
        await call("POST", `/exec/${Id}/start`, { Detach: false, Tty: true }),
      );
      const info = JSON.parse(
        (await ok(await call("GET", `/exec/${Id}/json`))).toString(),
      ) as { ExitCode: number };
      return { code: info.ExitCode, output: output.toString("utf8") };
    },
    async logs(tail = 60): Promise<string> {
      return demux(
        await ok(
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
 * Without a TTY, Docker puts 8 bytes in front of each block: channel (0-2),
 * three zeros, length. With a TTY the text arrives unchanged.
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
