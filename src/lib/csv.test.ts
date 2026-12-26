import { describe, expect, it } from "bun:test";

import { csvRow } from "./csv";

describe("csvRow", () => {
  it("quotes only what needs it", () => {
    expect(csvRow(["a", "b c", ""], ",")).toBe("a,b c,\r\n");
    expect(csvRow(['say "hi"', "a,b", "x\ny"], ",")).toBe(
      '"say ""hi""","a,b","x\ny"\r\n',
    );
    expect(csvRow(["a,b", "a;b"], ";")).toBe('a,b;"a;b"\r\n');
  });

  it("does not let a name become a formula", () => {
    expect(csvRow(['=HYPERLINK("x")', "+1", "-1", "@a"], ",")).toBe(
      `"'=HYPERLINK(""x"")",'+1,'-1,'@a\r\n`,
    );
  });
});
