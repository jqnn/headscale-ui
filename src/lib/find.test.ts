import { describe, expect, it } from "bun:test";

import { findAll, replaceAt } from "./find";

describe("findAll", () => {
  it("finds special characters literally", () => {
    expect(findAll("a.b a.b axb", "a.b", true)).toEqual([0, 4]);
    expect(findAll("(x)", "(", true)).toEqual([0]);
  });
  it("only distinguishes upper and lower case on request", () => {
    expect(findAll("Mira mira", "mira", false)).toEqual([0, 5]);
    expect(findAll("Mira mira", "mira", true)).toEqual([5]);
  });
  it("finds nothing without a search text and does not overlap", () => {
    expect(findAll("aaa", "", true)).toEqual([]);
    expect(findAll("aaaa", "aa", true)).toEqual([0, 2]);
  });
});

describe("replaceAt", () => {
  it("replaces every match, also with longer or empty text", () => {
    const text = "tag:a, tag:a";
    const places = findAll(text, "tag:a", true);
    expect(replaceAt(text, places, 5, "tag:lang")).toBe("tag:lang, tag:lang");
    expect(replaceAt(text, places, 5, "")).toBe(", ");
    // $& would have a special meaning in String.replace.
    expect(replaceAt(text, [0], 5, "$&")).toBe("$&, tag:a");
  });
});
