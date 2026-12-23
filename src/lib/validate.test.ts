import { describe, expect, it } from "bun:test";

import { de } from "~/test/setup";
import {
  EMAIL,
  isPassword,
  isWebAddress,
  LABEL,
  NODE_NAME,
  problemWith,
  USER_NAME,
} from "./validate";

describe("input rules", () => {
  it("says nothing about an empty field", () => {
    expect(problemWith("", EMAIL, "errors.email", de)).toBeNull();
    expect(problemWith("x", EMAIL, "errors.email", de)).toBe(
      de.t("errors.email"),
    );
    expect(problemWith("a@b.example", EMAIL, "errors.email", de)).toBeNull();
  });

  it("knows valid names", () => {
    expect(["pi", "pi-4", "4pi"].every((n) => NODE_NAME.test(n))).toBe(true);
    expect(
      ["-pi", "pi-", "Pi", "a b", "x".repeat(64)].some((n) =>
        NODE_NAME.test(n),
      ),
    ).toBe(false);
    expect(["mira", "mira.k_1@x"].every((n) => USER_NAME.test(n))).toBe(true);
    expect(["1mira", "mi ra"].some((n) => USER_NAME.test(n))).toBe(false);
    expect(LABEL.test("server-1")).toBe(true);
    expect(LABEL.test("1server")).toBe(false);
  });

  it("knows web addresses and passwords that are long enough", () => {
    expect(isWebAddress("https://hs.example")).toBe(true);
    expect(isWebAddress("http://headscale:8080")).toBe(true);
    expect(["hs.example", "https://", "ftp://x"].some(isWebAddress)).toBe(
      false,
    );
    expect(isPassword("123456789")).toBe(false);
    expect(isPassword("1234567890")).toBe(true);
  });
});
