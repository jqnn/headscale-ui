import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, mock } from "bun:test";

void mock.module("~/env", () => ({ env: {} }));

const { apiKeyIn, explain, versionInLog } = await import(".");
const { demux, docker, dockerAddress } = await import("./docker");
const { findHeadscale, socketIn } = await import("./kubernetes");

const frame = (channel: number, text: string) => {
  const head = Buffer.alloc(8);
  head[0] = channel;
  head.writeUInt32BE(Buffer.byteLength(text), 4);
  return Buffer.concat([head, Buffer.from(text)]);
};

describe("demux", () => {
  it("joins the blocks without their headers", () => {
    expect(
      demux(Buffer.concat([frame(1, "läuft\n"), frame(2, "Error: x\n")])),
    ).toBe("läuft\nError: x\n");
  });
  it("passes output with a TTY through", () => {
    expect(demux(Buffer.from("2026-12-22 INF bereit\n"))).toBe(
      "2026-12-22 INF bereit\n",
    );
    expect(demux(Buffer.alloc(0))).toBe("");
  });
});

describe("docker", () => {
  const dir = mkdtempSync(join(tmpdir(), "docker-"));
  const socket = join(dir, "docker.sock");
  const calls: string[] = [];
  let server: Server;

  beforeAll(async () => {
    server = createServer((req, res) => {
      let body = "";
      req.on("data", (c: Buffer) => (body += c.toString()));
      req.on("end", () => {
        calls.push(`${req.method} ${req.url} ${body}`.trim());
        const json = (status: number, value: unknown) =>
          res.writeHead(status).end(JSON.stringify(value));
        if (req.url!.startsWith("/containers/json"))
          json(
            200,
            req.url!.includes("zwei")
              ? [{ Id: "headscale-1" }, { Id: "headscale-2" }]
              : req.url!.includes("keiner")
                ? []
                : [{ Id: "headscale-1" }],
          );
        else if (!/headscale|e1/.exec(req.url!))
          json(404, { message: "No such container" });
        else if (req.url!.includes("/restart")) res.writeHead(204).end();
        else if (req.url!.endsWith("/exec")) json(201, { Id: "e1" });
        else if (req.url!.endsWith("/start"))
          res.writeHead(200).end("Error: kaputt\r\n");
        else if (req.url!.endsWith("/json")) json(200, { ExitCode: 1 });
        else res.writeHead(200).end(frame(2, "protokoll"));
      });
    });
    await new Promise<void>((done) => server.listen(socket, done));
  });
  afterAll(() => {
    server.close();
    rmSync(dir, { recursive: true });
  });

  it("restarts, executes and reads the log", async () => {
    calls.length = 0;
    const container = docker(socket, { name: "headscale" });
    await container.restart();
    expect(await container.exec(["headscale", "configtest"])).toEqual({
      code: 1,
      output: "Error: kaputt\r\n",
    });
    expect(await container.logs(5)).toBe("protokoll");
    expect(calls[0]).toBe("POST /containers/headscale/restart?t=10");
    expect(calls[1]).toContain('"Cmd":["headscale","configtest"]');
  });
  it("finds the container by a label if it is unique", async () => {
    calls.length = 0;
    await docker(socket, { label: "app=headscale" }).restart();
    expect(decodeURIComponent(calls[0]!)).toBe(
      'GET /containers/json?all=1&filters={"label":["app=headscale"]}',
    );
    expect(calls[1]).toBe("POST /containers/headscale-1/restart?t=10");
    await expect(docker(socket, { label: "zwei" }).restart()).rejects.toThrow(
      "2 Container",
    );
    await expect(docker(socket, { label: "keiner" }).restart()).rejects.toThrow(
      "Kein Container",
    );
  });
  it("also talks to Docker over the network", async () => {
    const seen: string[] = [];
    const proxy = createServer((req, res) => {
      seen.push(`${req.method} ${req.url}`);
      res.writeHead(req.url!.includes("/restart") ? 204 : 403).end();
    });
    await new Promise<void>((done) => proxy.listen(0, "127.0.0.1", done));
    const { port } = proxy.address() as AddressInfo;
    const container = docker(`tcp://127.0.0.1:${port}`, { name: "headscale" });
    await container.restart();
    expect(seen).toEqual(["POST /containers/headscale/restart?t=10"]);
    await expect(container.logs()).rejects.toThrow("lehnt das ab");
    proxy.close();
  });
  it("explains what is missing", async () => {
    await expect(docker(socket, { name: "anders" }).restart()).rejects.toThrow(
      "Docker kennt keinen Container namens anders.",
    );
    await expect(
      docker(join(dir, "fehlt.sock"), { name: "headscale" }).restart(),
    ).rejects.toThrow("nicht erreichbar");
  });
});

describe("dockerAddress", () => {
  it.each([
    ["/run/docker.sock", { socketPath: "/run/docker.sock" }],
    ["unix:///run/docker.sock", { socketPath: "/run/docker.sock" }],
    ["tcp://proxy", { host: "proxy", port: 2375, protocol: "http:", path: "" }],
    [
      "https://docker.example.com/v1/",
      {
        host: "docker.example.com",
        port: 443,
        protocol: "https:",
        path: "/v1",
      },
    ],
    [
      "tcp://[::1]:99",
      { host: "::1", port: "99", protocol: "http:", path: "" },
    ],
  ])("%s", (address, options) => {
    expect(dockerAddress(address)).toEqual(options);
  });
});

describe("findHeadscale", () => {
  const proc = mkdtempSync(join(tmpdir(), "proc-"));
  const start = (pid: string, ...args: string[]) => {
    mkdirSync(join(proc, pid), { recursive: true });
    writeFileSync(
      join(proc, pid, "cmdline"),
      args.map((a) => `${a}\0`).join(""),
    );
  };
  afterAll(() => rmSync(proc, { recursive: true }));

  it("only recognizes the running service", async () => {
    mkdirSync(join(proc, "self"));
    mkdirSync(join(proc, "3"));
    start("7", "/usr/bin/headscale", "nodes", "list");
    start("9", "sh", "-c", "headscale serve");
    expect(await findHeadscale(proc)).toBeNull();
    start("12", "/ko-app/headscale", "-c", "/etc/headscale/c.yaml", "serve");
    expect(await findHeadscale(proc)).toBe(12);
  });
});

describe("socketIn", () => {
  it("knows the default if config.yaml says nothing about it", () => {
    const usual = "/var/run/headscale/headscale.sock";
    expect(socketIn("")).toBe(usual);
    expect(socketIn("server_url: http://x\nunix_socket:\n")).toBe(usual);
    expect(socketIn("unix_socket: /run/hs.sock # here\n")).toBe("/run/hs.sock");
  });
});

describe("apiKeyIn", () => {
  it("reads both notations", () => {
    expect(apiKeyIn('"hskey-api-abc_DEF-123"\n')).toBe("hskey-api-abc_DEF-123");
    const old = `aBcDeF1.${"x".repeat(43)}`;
    expect(apiKeyIn(`2026-12-22 INF bereit\n"${old}"\n`)).toBe(old);
    // The random part may begin with a hyphen.
    const hyphen = `-cBdEf1.${"x".repeat(43)}`;
    expect(apiKeyIn(`"${hyphen}"\n`)).toBe(hyphen);
    expect(apiKeyIn("Error: 127.0.0.1:50443 refused")).toBeNull();
  });
});

describe("explain", () => {
  it("takes the last error without its prefix and without what follows", () => {
    expect(
      explain(
        [
          "Error: loading configuration: alt",
          "2026-12-22T01:00:00Z INF start",
          "\u001b[31mError: \u001b[0mloading configuration: dns.base_domain fehlt",
          "2026-12-22T01:00:02Z INF start",
        ].join("\n"),
      ),
    ).toBe("dns.base_domain fehlt");
  });
  it("says only once what every new attempt to start says", () => {
    const attempt = (second: number) =>
      `2026-12-26T05:00:0${second}Z FTL database version v0.30.0 is newer`;
    expect(explain([1, 2, 4, 8].map(attempt).join("\n"))).toBe(attempt(8));
  });

  it("falls back to error lines", () => {
    expect(explain("INF alles gut\nFTL port belegt\nINF ende")).toBe(
      "FTL port belegt",
    );
  });
});

describe("versionInLog", () => {
  const start =
    "2026-12-22T12:58:57Z INF starting headscale commit=5aea version=v0.29.8\n";
  it("takes the last start", () => {
    expect(versionInLog(start)).toBe("v0.29.8");
    expect(versionInLog(start + start.replace("0.29.8", "0.30.0-beta.1"))).toBe(
      "v0.30.0-beta.1",
    );
  });
  it("recognizes 0.30 by it rejecting the old file", () => {
    expect(
      versionInLog(
        `${start}Error: loading config file /c.yaml: Fatal config error: configuration key acme_email was removed in 0.30\n`,
      ),
    ).toBe("0.30");
  });
  it("does not guess", () => {
    expect(versionInLog("2026-12-22 INF bereit")).toBeNull();
  });
});
