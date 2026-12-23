import { describe, expect, it } from "bun:test";

import { inTurn } from "./in-turn";

describe("inTurn", () => {
  it("carries on after a failure and says what is left over", async () => {
    const seen: [string, number][] = [];
    const failed = await inTurn(["a", "b", "c"], async (item, index) => {
      seen.push([item, index]);
      if (item === "b") throw new Error("no");
    });
    expect(seen).toEqual([
      ["a", 0],
      ["b", 1],
      ["c", 2],
    ]);
    expect(failed).toEqual([{ item: "b", error: new Error("no") }]);
  });
});
