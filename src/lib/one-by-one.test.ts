import { describe, expect, it } from "bun:test";

import { oneByOne, sharedOneByOne } from "./one-by-one";
import type * as OneByOne from "./one-by-one";

type Turn = ReturnType<typeof oneByOne>;

const inOrder = async (first: Turn, second = first) => {
  const steps: string[] = [];
  const work = (turn: Turn, name: string, fails = false) =>
    turn(async () => {
      steps.push(`${name} starts`);
      await Bun.sleep(5);
      steps.push(`${name} ends`);
      if (fails) throw new Error(name);
      return name;
    });
  const all = await Promise.allSettled([
    work(first, "a", true),
    work(second, "b"),
  ]);
  return { steps, status: all.map((r) => r.status) };
};

describe("oneByOne", () => {
  it("starts the next only when the previous one is done, even if it failed", async () => {
    const { steps, status } = await inOrder(oneByOne());
    expect(steps).toEqual(["a starts", "a ends", "b starts", "b ends"]);
    expect(status).toEqual(["rejected", "fulfilled"]);
  });
});

// Next bundles pages and background work separately, each with its own copy.
const copy = (name: string) =>
  import(`./one-by-one?copy=${name}`) as Promise<typeof OneByOne>;

describe("sharedOneByOne", () => {
  it("is one queue for every copy of the module", async () => {
    const [pages, background] = await Promise.all([copy("a"), copy("b")]);
    expect(pages.sharedOneByOne).not.toBe(background.sharedOneByOne);
    const { steps } = await inOrder(
      pages.sharedOneByOne("test"),
      background.sharedOneByOne("test"),
    );
    expect(steps).toEqual(["a starts", "a ends", "b starts", "b ends"]);
  });

  it("keeps queues with different names apart", () => {
    expect(sharedOneByOne("one")).not.toBe(sharedOneByOne("other"));
    expect(sharedOneByOne("one")).toBe(sharedOneByOne("one"));
  });
});
