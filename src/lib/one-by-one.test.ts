import { describe, expect, it } from "bun:test";

import { oneByOne } from "./one-by-one";

describe("oneByOne", () => {
  it("starts the next only when the previous one is done, even if it failed", async () => {
    const turn = oneByOne();
    const steps: string[] = [];
    const work = (name: string, fails = false) =>
      turn(async () => {
        steps.push(`${name} starts`);
        await Bun.sleep(5);
        steps.push(`${name} ends`);
        if (fails) throw new Error(name);
        return name;
      });
    const all = await Promise.allSettled([work("a", true), work("b")]);
    expect(steps).toEqual(["a starts", "a ends", "b starts", "b ends"]);
    expect(all.map((r) => r.status)).toEqual(["rejected", "fulfilled"]);
  });
});
