import { mkdtempSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, mock } from "bun:test";

void mock.module("~/env", () => ({ env: {} }));

const { explain, versionInLog } = await import(".");
const { demux, docker } = await import("./docker");

const frame = (channel: number, text: string) => {
  const head = Buffer.alloc(8);
  head[0] = channel;
  head.writeUInt32BE(Buffer.byteLength(text), 4);
  return Buffer.concat([head, Buffer.from(text)]);
};

describe("demux", () => {
  it("setzt die Blöcke ohne ihre Köpfe zusammen", () => {
    expect(
      demux(Buffer.concat([frame(1, "läuft\n"), frame(2, "Error: x\n")])),
    ).toBe("läuft\nError: x\n");
  });
  it("reicht Ausgaben mit TTY durch", () => {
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
        if (!/headscale|e1/.exec(req.url!))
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

  it("startet neu, führt aus und liest das Protokoll", async () => {
    const container = docker(socket, "headscale");
    await container.restart();
    expect(await container.exec(["headscale", "configtest"])).toEqual({
      code: 1,
      output: "Error: kaputt\r\n",
    });
    expect(await container.logs(5)).toBe("protokoll");
    expect(calls[0]).toBe("POST /containers/headscale/restart?t=10");
    expect(calls[1]).toContain('"Cmd":["headscale","configtest"]');
  });
  it("erklärt, was fehlt", async () => {
    await expect(docker(socket, "anders").restart()).rejects.toThrow(
      "Docker kennt keinen Container namens anders.",
    );
    await expect(
      docker(join(dir, "fehlt.sock"), "headscale").restart(),
    ).rejects.toThrow("nicht erreichbar");
  });
});

describe("explain", () => {
  it("nimmt den letzten Fehler ohne Vorspann und ohne das, was danach kommt", () => {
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
  it("fällt auf Fehlerzeilen zurück", () => {
    expect(explain("INF alles gut\nFTL port belegt\nINF ende")).toBe(
      "FTL port belegt",
    );
  });
});

describe("versionInLog", () => {
  const start =
    "2026-12-22T12:58:57Z INF starting headscale commit=5aea version=v0.29.8\n";
  it("nimmt den letzten Start", () => {
    expect(versionInLog(start)).toBe("v0.29.8");
    expect(versionInLog(start + start.replace("0.29.8", "0.30.0-beta.1"))).toBe(
      "v0.30.0-beta.1",
    );
  });
  it("erkennt 0.30 daran, dass es die alte Datei ablehnt", () => {
    expect(
      versionInLog(
        `${start}Error: loading config file /c.yaml: Fatal config error: configuration key acme_email was removed in 0.30\n`,
      ),
    ).toBe("0.30");
  });
  it("rät nicht", () => {
    expect(versionInLog("2026-12-22 INF bereit")).toBeNull();
  });
});
