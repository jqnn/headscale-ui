import { afterEach, describe, expect, it, setSystemTime } from "bun:test";

import { finished, progress, working } from "./progress";

describe("progress", () => {
  afterEach(() => {
    finished();
    setSystemTime();
  });

  it("says what is happening and how long it may still take", () => {
    expect(progress()).toBeNull();
    const start = new Date("2026-01-01T00:00:00Z").getTime();
    setSystemTime(start);
    working("wait", { limitMs: 20_000 });
    setSystemTime(start + 5_000);
    expect(progress()).toEqual({
      step: "wait",
      undo: false,
      share: 0.25,
      secondsLeft: 15,
    });
    setSystemTime(start + 60_000);
    expect(progress()).toMatchObject({ share: 1, secondsLeft: 0 });
  });

  it("knows when the old state is coming back", () => {
    working("restart", { undo: true });
    expect(progress()).toMatchObject({ step: "restart", undo: true, share: 0 });
    finished();
    expect(progress()).toBeNull();
  });
});
