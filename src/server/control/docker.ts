import "server-only";

import { request as http, type RequestOptions } from "node:http";
import { request as https } from "node:https";

import { getI18n } from "~/i18n/server";
import { Explained } from "~/server/explained";

/** A path, unix://, tcp://, http:// or https:// */
export function dockerAddress(address: string): RequestOptions {
  if (!/^(tcp|https?):\/\//.test(address))
    return { socketPath: address.replace(/^unix:\/\//, "") };
  const url = new URL(address.replace(/^tcp:/, "http:"));
  const tls = url.protocol === "https:";
  return {
    protocol: url.protocol,
    host: url.hostname.replace(/^\[|\]$/g, ""),
    // A web address does not include the usual port.
    port: url.port || (address.startsWith("tcp:") ? 2375 : tls ? 443 : 80),
    path: url.pathname.replace(/\/+$/, ""),
  };
}

/** How to find the container: by name or by a label. */
export type Target = { name: string } | { label: string };

/** Small client for the few Docker calls we need. */
export function docker(address: string, target: Target) {
  const { path: prefix = "", ...options } = dockerAddress(address);
  const request = options.protocol === "https:" ? https : http;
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
          ...options,
          method,
          path: prefix + path,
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
              ? t("errors.dockerAccess", { socketPath: address })
              : ["ENOENT", "ECONNREFUSED", "ENOTFOUND"].includes(
                    error.code ?? "",
                  )
                ? t("errors.dockerSocket", { socketPath: address })
                : error.message,
          ),
        ),
      );
      req.end(payload);
    });
  };

  const ok = async (r: { status: number; body: Buffer }) => {
    if (r.status < 400) return r.body;
    let message = r.body.toString("utf8");
    try {
      message = (JSON.parse(message) as { message: string }).message;
    } catch {
      // The response was not JSON, so show the text instead.
    }
    throw new Explained(
      r.status === 404
        ? (await getI18n()).t("errors.dockerContainer", {
            container: "name" in target ? target.name : target.label,
          })
        : // A socket proxy blocks whatever nobody has allowed.
          r.status === 403
          ? (await getI18n()).t("errors.dockerForbidden", { address })
          : `Docker: ${message}`,
    );
  };

  /** After being recreated the container has a new ID, so look it up each time. */
  const find = async (): Promise<string> => {
    if ("name" in target) return encodeURIComponent(target.name);
    const { label } = target;
    const filters = encodeURIComponent(JSON.stringify({ label: [label] }));
    const found = JSON.parse(
      (
        await ok(await call("GET", `/containers/json?all=1&filters=${filters}`))
      ).toString(),
    ) as { Id: string }[];
    if (found.length !== 1)
      throw new Explained(
        (await getI18n()).t("errors.dockerLabel", { label, n: found.length }),
      );
    return found[0]!.Id;
  };

  return {
    async restart() {
      await ok(await call("POST", `/containers/${await find()}/restart?t=10`));
    },
    async exec(cmd: string[]): Promise<{ code: number; output: string }> {
      const created = await ok(
        await call("POST", `/containers/${await find()}/exec`, {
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
            `/containers/${await find()}/logs?stdout=1&stderr=1&tail=${tail}`,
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
