import { afterAll, afterEach, beforeAll, describe, expect, it } from "bun:test";

import { http, once } from "./http";
import { v0Client } from "./v0";
import { v1Client } from "./v1";

const asked: string[] = [];
let body = "{}";
let status = 200;
let server: ReturnType<typeof Bun.serve>;
beforeAll(() => {
  server = Bun.serve({
    port: 0,
    fetch: (request) => {
      asked.push(request.method);
      return new Response(body, { status });
    },
  });
});
afterEach(() => {
  asked.splice(0);
  status = 200;
});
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

  it("say what is wrong with the rules", async () => {
    status = 422;
    body = JSON.stringify({
      code: "policy_invalid",
      detail: "The policy is not valid. The policy in force stays.",
      errors: [],
      details: {
        policyErrors: [{ message: 'unknown tag "tag:x"', line: 1, column: 5 }],
        failedTests: [
          {
            src: "100.64.0.3",
            dst: "tag:nas:443",
            want: "deny",
            got: "accept",
          },
        ],
      },
    });
    const client = v0Client(http(server.url.href), "0.30.0");
    const error = (cause: Error) => cause.message;
    expect(await client.setPolicy("{}").catch(error)).toBe(
      'unknown tag "tag:x"\n100.64.0.3 -> tag:nas:443: expected DENIED',
    );
    expect(await client.checkPolicy("{}").catch(error)).toContain("tag:x");
  });

  it("do not matter if a join key is gone already", async () => {
    const client = v0Client(http(server.url.href), "0.30.0");
    body = '{"code":"not_found","detail":"No auth key has this ID."}';
    status = 404;
    await client.revokeAuthKey("7");
    status = 500;
    const failed = await client.revokeAuthKey("7").then(
      () => false,
      () => true,
    );
    expect(failed).toBe(true);
    expect(asked).toEqual(["DELETE", "DELETE"]);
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
