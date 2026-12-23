import { describe, expect, it } from "bun:test";

import { de } from "~/test/setup";

describe("dates", () => {
  it("does not fail or lie about a date it cannot read", () => {
    for (const bad of ["", "never", "2026-99-99"]) {
      expect(de.date(bad)).toBe("unbekannt");
      expect(de.dateTime(bad)).toBe("unbekannt");
      expect(de.monthYear(bad)).toBe("unbekannt");
      expect(de.ago(bad)).toBe("unbekannt");
    }
    expect(de.date("2026-12-23T12:00:00Z")).toBe("23.12.2026");
  });
});
