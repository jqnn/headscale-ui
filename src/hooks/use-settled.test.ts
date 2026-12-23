import { describe, expect, it } from "bun:test";

import { holdFor, PATIENCE, VISIBLE } from "./use-settled";

describe("holdFor", () => {
  it("does not hold up answers that came before anything was visible", () => {
    expect(holdFor(0)).toBe(0);
    expect(holdFor(PATIENCE - 1)).toBe(0);
  });
  it("keeps the placeholder for a moment once it is visible", () => {
    expect(holdFor(PATIENCE)).toBe(VISIBLE);
    expect(holdFor(PATIENCE + 150)).toBe(VISIBLE - 150);
    expect(holdFor(PATIENCE + VISIBLE + 5000)).toBe(0);
  });
});
