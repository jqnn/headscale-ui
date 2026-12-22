import { describe, expect, it } from "bun:test";

import { barePrefix, isOurs } from "./api-key";
import { distinguish, personName } from "./nodes";

describe("distinguish", () => {
  const user = (id: string, name: string, displayName = "", email = "") => ({
    id,
    name,
    displayName,
    email,
  });
  it("distinguishes people with the same name, leaves others untouched", () => {
    const users = [
      user("1", "mira"),
      user("2", "mira", "", "mira@heim.test"),
      user("3", "theo", "Theo"),
      user("4", "t2", "Theo"),
      user("5", "ruth", "Ruth", "ruth@heim.test"),
    ];
    expect(distinguish(users).map(personName)).toEqual([
      "mira",
      "mira (mira@heim.test)",
      "Theo (theo)",
      "Theo (t2)",
      "Ruth",
    ]);
  });
});

describe("API keys", () => {
  it("resolves the 0.29 mask and keeps hyphens in the prefix", () => {
    expect(barePrefix("hskey-api-M7Ed_ZxPcaI2-***")).toBe("M7Ed_ZxPcaI2");
    expect(barePrefix("hskey-api-M7Ed_ZxPcaI--***")).toBe("M7Ed_ZxPcaI-");
    expect(barePrefix("M7Ed_ZxPcaI2")).toBe("M7Ed_ZxPcaI2");
  });
  it("recognizes its own key", () => {
    const key = "hskey-api-M7Ed_ZxPcaI2-geheim";
    expect(isOurs("hskey-api-M7Ed_ZxPcaI2-***", key)).toBe(true);
    expect(isOurs("hskey-api-ZyiphX7xSrzK-***", key)).toBe(false);
    expect(isOurs("", key)).toBe(false);
    expect(isOurs("hskey-api-M7Ed_ZxPcaI2-***", undefined)).toBe(false);
  });
});
