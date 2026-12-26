import { describe, expect, it } from "bun:test";

import { isProblem, isRoutine, parseLog } from "./log-lines";

describe("parseLog", () => {
  it("reads the text format", () => {
    expect(
      parseLog(
        "2026-12-25T20:34:33Z INF starting headscale version=v0.30.0-beta.1\n" +
          "2026-12-25T20:34:33+01:00 WRN \u001b[1mslow\u001b[0m\r\n",
      ),
    ).toEqual([
      {
        time: "2026-12-25T20:34:33Z",
        level: "info",
        text: "starting headscale version=v0.30.0-beta.1",
      },
      { time: "2026-12-25T20:34:33+01:00", level: "warn", text: "slow" },
    ]);
  });

  it("keeps the reasons with the error they belong to", () => {
    const [line, ...rest] = parseLog(
      '2026-12-25T20:34:17Z FTL \nWARN: The "a" key is deprecated.\nFATAL: The "b" key has been removed.\n\n',
    );
    expect(rest).toEqual([]);
    expect(line).toEqual({
      time: "2026-12-25T20:34:17Z",
      level: "error",
      text: 'WARN: The "a" key is deprecated.\nFATAL: The "b" key has been removed.',
    });
  });

  it("reads JSON with seconds or text as time", () => {
    expect(
      parseLog(
        '{"level":"error","error":"no such table","time":1798230873,"message":"query failed"}\n' +
          '{"level":"info","time":"2026-12-25T20:34:33Z","message":"ok","status":200}',
      ),
    ).toEqual([
      {
        time: "2026-12-25T20:34:33.000Z",
        level: "error",
        text: "query failed error=no such table",
      },
      { time: "2026-12-25T20:34:33Z", level: "info", text: "ok status=200" },
    ]);
  });

  it("shows everything else as it is", () => {
    const lines = parseLog("panic: boom\n{broken\n");
    expect(lines.map((line) => line.text)).toEqual(["panic: boom", "{broken"]);
    expect(lines.some(isProblem)).toBe(false);
  });
});

describe("isRoutine", () => {
  const request = (method: string, path: string, status: number) =>
    `2026-12-26T07:00:26Z INF http request bytes=650 elapsed=53.09 method=${method} path=${path} proto=HTTP/1.1 remote=172.17.0.1:51004 status=${status}`;
  const kept = (...lines: string[]) =>
    parseLog(lines.join("\n"))
      .filter((line) => !isRoutine(line))
      .map((line) =>
        line.text.replace(/ (?:bytes|elapsed|proto|remote)=\S+/g, ""),
      );

  it("recognizes what devices and this interface ask for all the time", () => {
    expect(
      kept(
        request("GET", "/version", 200),
        request("GET", "/health", 200),
        request("GET", "/api/v1/policy", 200),
        request("GET", "/api/headscale/v0/nodes", 200),
        request("GET", "/api/v2/tailnet/-/devices", 200),
        request("GET", "/key?v=130", 200),
        request("POST", "/ts2021", 101),
        request("POST", "/machine/map", 200),
        request("GET", "/derp/latency-check", 200),
        '{"level":"info","bytes":650,"method":"GET","path":"/api/v1/user","status":200,"time":1798230873,"message":"http request"}',
      ),
    ).toEqual([]);
  });

  it("keeps changes, failures, sign-ins and everything that is no request", () => {
    const telling = [
      request("PUT", "/api/v1/policy", 200),
      request("GET", "/api/v1/policy", 401),
      request("POST", "/machine/map", 500),
      request("GET", "/oidc/callback", 200),
      request("GET", "/versions-of-something", 200),
      "2026-12-26T07:00:45Z INF node connected node.name=nas path=/machine/map status=200",
    ];
    expect(kept(...telling)).toHaveLength(telling.length);
  });
});
