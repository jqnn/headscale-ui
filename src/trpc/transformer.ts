import SuperJSON from "superjson";

/**
 * Large lists such as all devices usually stay the same from one request to the
 * next. Server and browser then pass on the same list, and it only has to be
 * converted once.
 */
function once<R>(convert: (value: never) => R) {
  const known = new WeakMap<object, R>();
  return (value: unknown): R => {
    const key = listIn(value);
    if (!key) return convert(value as never);
    let result = known.get(key);
    if (result === undefined)
      known.set(key, (result = convert(value as never)));
    return result;
  };
}

/** Only lists: other values may be changed by whoever holds on to them. */
const listIn = (value: unknown): object | null =>
  Array.isArray(value)
    ? value
    : typeof value === "object" &&
        value !== null &&
        "json" in value &&
        Array.isArray(value.json)
      ? value.json
      : null;

export const transformer = {
  input: SuperJSON,
  output: {
    serialize: once(SuperJSON.serialize),
    deserialize: once(SuperJSON.deserialize),
  },
};

/** For data that arrives together with the page: one text instead of a tree. */
export const pageData = {
  serialize: once(SuperJSON.stringify),
  deserialize: (text: string): unknown => SuperJSON.parse(text),
};
