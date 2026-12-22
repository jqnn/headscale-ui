import { describe, expect, it } from "bun:test";

import { periodMinutes, validPeriod } from "./period";

describe("checkPeriod", () => {
  it.each([
    ["90m", 90],
    ["1h30m", 90],
    ["168h", 10080],
    ["7d", null],
    ["h", null],
    ["", null],
  ])("%s", (text, minutes) => {
    expect(periodMinutes(text)).toBe(minutes);
  });
  it("is valid between one minute and seven days", () => {
    expect(["", "always", "1m", "168h"].every(validPeriod)).toBe(true);
    expect(["0m", "169h", "7d", "bald"].some(validPeriod)).toBe(false);
  });
});
