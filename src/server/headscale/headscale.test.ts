import { afterAll, afterEach, beforeAll, describe, expect, it } from "bun:test";

import { http, once } from "./http";
import { v1Client } from "./v1";

const asked: string[] = [];
let body = "{}";
let server: ReturnType<typeof Bun.serve>;
beforeAll(() => {
  server = Bun.serve({
    port: 0,
    fetch: (request) => {
      asked.push(request.method);
      return new Response(body);
    },
  });
});
afterEach(() => void asked.splice(0));
afterAll(() => void server.stop(true));

describe("Answers from Headscale", () => {
  it("are recognized as unchanged", async () => {
    const request = http(server.url.href);
    body = '{"nodes":[1]}';
    const first = await request("/a");
    expect(await request("/a")).toBe(first);
    body = '{"nodes":[2]}';
    expect(await request("/a")).toEqual({ nodes: [2] });
    expect(asked).toHaveLength(3);
  });

  it("are converted once, unless an entry has become outdated", () => {
    const list = [1, 2];
    let valid = true;
    const convert = () =>
      once(
        list,
        (n) => ({ n }),
        () => valid,
      );
    const first = convert();
    expect(convert()).toBe(first);
    valid = false;
    expect(convert()).not.toBe(first);
  });

  it("still notice when a device expires", async () => {
    const soon = new Date(Date.now() + 40).toISOString();
    const answer = {
      nodes: [{ id: "1", givenName: "nas", ipAddresses: [], expiry: soon }],
    };
    const client = v1Client(<T>() => Promise.resolve(answer as T), "0.29.0");
    expect((await client.nodes())[0]?.expired).toBe(false);
    await Bun.sleep(60);
    expect((await client.nodes())[0]?.expired).toBe(true);
  });
});
