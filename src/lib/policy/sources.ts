import type { HsUser } from "~/lib/headscale-types";
import { groupsOf, setGroups } from "./groups";
import { marksIn, setMark } from "./marks";
import { parsePolicy } from "./model";

/**
 * A group in the rules can follow one at the identity provider. Its name is a
 * note inside the list of members.
 */
const NAME = "members of";

/** Which group at the provider a group follows, by its key. */
export function sourcesOf(text: string): Map<string, string> {
  const sources = new Map<string, string>();
  for (const [key, value] of marksIn(text, "groups", NAME))
    try {
      const name: unknown = JSON.parse(value);
      if (typeof name === "string" && name) sources.set(key, name);
    } catch {
      // Edited by hand. Then the members stay as they are.
    }
  return sources;
}

/** Lets a group follow one at the provider, or no longer (undefined). */
export const withSource = (
  text: string,
  key: string,
  source: string | undefined,
): string =>
  setMark(
    text,
    ["groups", key],
    NAME,
    // The name must not end the comment.
    source && JSON.stringify(source).replaceAll("*/", "*\\/"),
  );

/** Someone the provider has said something about, and their groups there. */
export type Known = { user: HsUser; groups: string[] };

/**
 * Brings the members in line with the provider. It decides about everyone it
 * has told this interface about, all others stay as someone entered them.
 */
export function followSources(text: string, people: Known[]): string {
  const sources = [...sourcesOf(text)];
  if (!sources.length) return text;
  const { policy } = parsePolicy(text);
  let next = text;
  for (const { user, groups } of people) {
    const current = groupsOf(policy, user);
    const wanted = new Set(current);
    for (const [key, source] of sources)
      if (groups.includes(source)) wanted.add(key);
      else wanted.delete(key);
    // Usually everything is right already.
    if (wanted.size !== current.length || current.some((k) => !wanted.has(k)))
      next = setGroups(next, user, [...wanted]);
  }
  return next;
}
