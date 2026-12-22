import { createTwoFilesPatch } from "diff";

/** Changed lines with some context, without the header with file names. */
export const patchOf = (before: string, after: string) =>
  createTwoFilesPatch("", "", before, after, undefined, undefined, {
    context: 2,
  })
    .split("\n")
    .slice(before === after ? 0 : 4)
    .join("\n");
