import { expect, it } from "bun:test";

import { patchOf } from "./diff";

it("shows only changed lines with context, without a header", () => {
  const text = "eins\nzwei\ndrei\nvier\nfünf\n";
  expect(patchOf(text, text.replace("vier", "4"))).toBe(
    "@@ -2,4 +2,4 @@\n zwei\n drei\n-vier\n+4\n fünf\n",
  );
  expect(patchOf("", "neu")).toContain("+neu");
});
