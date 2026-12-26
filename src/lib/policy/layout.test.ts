import { describe, expect, it } from "bun:test";

import { node } from "~/test/node";
import { de } from "~/test/setup";
import { layoutMap } from "./layout";

/** One group per number, with that many devices. */
const net = (...sizes: number[]) =>
  sizes.flatMap((size, group) =>
    Array.from({ length: size }, (_, i) =>
      node(`${group}-${i}`, {
        owner: { id: `${group}`, name: `person ${group}`, displayName: "" },
      }),
    ),
  );
const networks = {
  "a single device": net(1),
  "two people": net(1, 1),
  "a family": net(4, 4, 2, 2, 1),
  "a company": net(...Array.from({ length: 30 }, (_, i) => 1 + (i % 9))),
};

describe("layoutMap", () => {
  it("keeps every group on the map, apart from the others", () => {
    for (const [name, nodes] of Object.entries(networks))
      for (const width of [340, 800, 1200]) {
        const { groups, height } = layoutMap(nodes, width, 440, de);
        for (const g of groups) {
          const where = `${name} at ${width}: ${g.title}`;
          expect(g.x - g.r, where).toBeGreaterThanOrEqual(0);
          expect(g.x + g.r, where).toBeLessThanOrEqual(width);
          expect(g.y - g.r, where).toBeGreaterThanOrEqual(0);
          expect(g.y + g.r, where).toBeLessThanOrEqual(height);
          for (const other of groups)
            if (other !== g)
              expect(
                Math.hypot(g.x - other.x, g.y - other.y),
                where,
              ).toBeGreaterThan(g.r + other.r);
        }
      }
  });

  /** From here on a device shows its name. */
  const NAMED = 56;

  it("lies on a wide screen and leaves room for names", () => {
    const { groups, height, slot } = layoutMap(
      networks["a family"],
      800,
      440,
      de,
    );
    const size = (axis: "x" | "y") =>
      Math.max(...groups.map((g) => g[axis] + g.r)) -
      Math.min(...groups.map((g) => g[axis] - g.r));
    expect(size("x") / 800).toBeGreaterThan(0.9);
    expect(size("y")).toBeLessThan(size("x"));
    expect(height).toBeLessThan(800);
    expect(slot).toBeGreaterThan(NAMED);
  });

  it("stands on a phone, so that names fit there as well", () => {
    const { slot, height } = layoutMap(networks["a family"], 358, 440, de);
    expect(slot).toBeGreaterThan(NAMED);
    expect(height).toBeLessThan(1.6 * 358);
  });

  it("does not blow up a small network", () => {
    const { groups, slot, height } = layoutMap(net(1), 1200, 440, de);
    expect(slot).toBeLessThan(130);
    expect(height).toBe(440);
    expect(groups[0]!.x).toBeCloseTo(600, 0);
  });
});
