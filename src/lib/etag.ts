/** Behind a proxy that compresses, `W/` may have been added. */
const bare = (tag: string) => tag.trim().replace(/^W\//, "");

/** Whether the browser says that it already has this version. */
export const isKnown = (ifNoneMatch: string | null, tag: string) =>
  ifNoneMatch?.split(",").some((known) => bare(known) === bare(tag)) ?? false;
