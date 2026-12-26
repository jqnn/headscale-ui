import { describe, expect, it } from "bun:test";

import { isNewer } from "./version";

describe("isNewer", () => {
  it("compares numbers as numbers", () => {
    expect(isNewer("v0.29.10", "0.29.9")).toBe(true);
    expect(isNewer("0.29.9", "v0.29.10")).toBe(false);
    expect(isNewer("1.0.0", "0.30.2")).toBe(true);
    expect(isNewer("0.29.9", "0.29.9")).toBe(false);
  });

  it("knows that previews come before the finished version", () => {
    expect(isNewer("0.30.0", "0.30.0-beta.1")).toBe(true);
    expect(isNewer("0.30.0-beta.10", "0.30.0-beta.2")).toBe(true);
    expect(isNewer("0.30.0-beta.1", "0.30.0")).toBe(false);
    // The latest finished version must not talk anyone into going back.
    expect(isNewer("0.29.9", "0.30.0-beta.1")).toBe(false);
  });

  it("says nothing about versions without a number", () => {
    expect(isNewer("0.30.0", "dev")).toBe(false);
    expect(isNewer("0.4.0", "nightly-20261220-abc1234")).toBe(false);
  });
});
