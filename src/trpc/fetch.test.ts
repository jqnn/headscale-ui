import { afterAll, beforeAll, expect, it } from "bun:test";

import { isKnown } from "~/lib/etag";
import { fetchChanged } from "./fetch";
import { transformer } from "./transformer";

let version = 1;
let full = 0;
let server: ReturnType<typeof Bun.serve>;
beforeAll(() => {
  server = Bun.serve({
    port: 0,
    fetch: (request) => {
      const tag = `"${version}"`;
      if (isKnown(request.headers.get("if-none-match"), tag))
        return new Response(null, { status: 304 });
      full++;
      return Response.json([version], { headers: { ETag: `W/${tag}` } });
    },
  });
});
afterAll(() => void server.stop(true));

it("only fetches what has changed", async () => {
  const get = async () =>
    (await fetchChanged(server.url, { method: "GET" })).json();
  const first = await get();
  expect(first).toEqual([1]);
  expect(await get()).toBe(first);
  expect(full).toBe(1);
  version = 2;
  expect(await get()).toEqual([2]);
  expect(full).toBe(2);
});

it("converts the same list only once, but never other values", () => {
  const { serialize, deserialize } = transformer.output;
  const list = [{ at: new Date(0) }];
  const sent = serialize(list);
  expect(serialize(list)).toBe(sent);
  expect(deserialize(sent)).toEqual(list);
  expect(deserialize(sent)).toBe(deserialize(sent));

  const counter = { n: 1 };
  serialize(counter);
  counter.n = 2;
  expect(serialize(counter)).toEqual({ json: { n: 2 } });
});
