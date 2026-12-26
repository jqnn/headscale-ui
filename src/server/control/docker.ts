import "server-only";

import {
  request as http,
  type IncomingMessage,
  type RequestOptions,
} from "node:http";
import { request as https } from "node:https";
import { basename, dirname } from "node:path";
import { pipeline } from "node:stream/promises";
import { pack, type Pack } from "tar-stream";

import { getI18n } from "~/i18n/server";
import { Explained } from "~/server/explained";
import { addFile, entriesOf, hashOf, saveEntry } from "~/server/tar";
import type { Files } from "./files";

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
  type Body = { type: string; content: Pack | string };
  /** The answer as soon as it begins. */
  const send = async (
    method: string,
    path: string,
    body?: Body,
    timeoutMs = 60_000,
  ) => {
    const { t } = await getI18n();
    return new Promise<IncomingMessage>((resolve, reject) => {
      const req = request(
        {
          ...options,
          method,
          path: prefix + path,
          headers: body && {
            "Content-Type": body.type,
            ...(typeof body.content === "string" && {
              "Content-Length": Buffer.byteLength(body.content),
            }),
          },
          timeout: timeoutMs,
        },
        resolve,
      );
      req.on("timeout", () =>
        req.destroy(new Explained(t("errors.dockerTimeout"))),
      );
      req.on("error", (error: NodeJS.ErrnoException) =>
        reject(
          error.code === "EACCES"
            ? new Explained(t("errors.dockerAccess", { socketPath: address }))
            : ["ENOENT", "ECONNREFUSED", "ENOTFOUND"].includes(error.code ?? "")
              ? new Explained(t("errors.dockerSocket", { socketPath: address }))
              : error,
        ),
      );
      if (body && typeof body.content !== "string")
        pipeline(body.content, req).catch(reject);
      else req.end(body?.content);
    });
  };
  const collect = async (res: IncomingMessage) => {
    const chunks: Buffer[] = [];
    for await (const chunk of res) chunks.push(chunk as Buffer);
    return { status: res.statusCode ?? 0, body: Buffer.concat(chunks) };
  };
  const call = async (method: string, path: string, body?: unknown) =>
    collect(
      await send(
        method,
        path,
        body === undefined
          ? undefined
          : { type: "application/json", content: JSON.stringify(body) },
      ),
    );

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
          : `Docker: ${message || r.status}`,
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

  const archive = async (path: string) =>
    `/containers/${await find()}/archive?path=${encodeURIComponent(path)}`;

  /** Follows a link to the file itself. null: there is no such file. */
  const locate = async (path: string) => {
    const res = await send("HEAD", await archive(path));
    const answer = await collect(res);
    if (answer.status === 404) {
      // The answer is the same if there is no such container.
      await ok(await call("GET", `/containers/${await find()}/json`));
      return null;
    }
    await ok(answer);
    const { size, linkTarget } = JSON.parse(
      Buffer.from(
        String(res.headers["x-docker-container-path-stat"]),
        "base64",
      ).toString(),
    ) as { size: number; linkTarget: string };
    return { path: linkTarget || path, size };
  };

  const files: Files = {
    size: async (path) => (await locate(path))?.size ?? null,

    async read(path, to) {
      const found = await locate(path);
      if (!found) return null;
      const res = await send("GET", await archive(found.path));
      if (res.statusCode !== 200) await ok(await collect(res));
      for await (const entry of entriesOf(res)) {
        const { type, mode = 0o600, uid = 0, gid = 0 } = entry.header;
        if (type !== "file") break;
        await saveEntry(entry, to);
        return { mode: mode & 0o7777, uid, gid };
      }
      throw new Explained(`${path} is not a file.`);
    },

    async write(path, from, owner) {
      const { t } = await getI18n();
      const target = (await locate(path))?.path ?? path;
      const folder = dirname(target);
      if (!(await locate(folder)))
        throw new Explained(t("errors.folderMissing", { path: folder }));
      const content = pack();
      const [res] = await Promise.all([
        send("PUT", await archive(folder), {
          type: "application/x-tar",
          content,
        }),
        addFile(content, { name: basename(target), ...owner }, from).then(() =>
          content.finalize(),
        ),
      ]);
      await ok(await collect(res));
      // If the file is mounted on its own, Docker reports success although
      // nothing has arrived.
      const copy = `${from}.written`;
      await files.read(target, copy);
      if ((await hashOf(copy)) !== (await hashOf(from)))
        throw new Explained(t("errors.dockerNotWritten", { path }));
    },
  };

  return {
    files,
    /** `work` takes place while the container is stopped. */
    async restart(work?: () => Promise<void>) {
      const container = `/containers/${await find()}`;
      if (!work) {
        await ok(await call("POST", `${container}/restart?t=10`));
        return;
      }
      await ok(await call("POST", `${container}/stop?t=10`));
      try {
        await work();
      } finally {
        // It also starts what is not running, and unlike "start" a socket proxy
        // that allows stopping always allows this as well.
        await ok(await call("POST", `${container}/restart?t=10`));
      }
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
