import { marksIn, setMark } from "./marks";

/** The lists of rules in the text. */
const RULE_LISTS = ["acls", "grants", "ssh"] as const;
export type RuleList = (typeof RULE_LISTS)[number];

/** A rule can end on its own. The time is a note inside the rule. */
const NAME = "until";

/** When rules end, by their id, e.g. "acls/0" or "ssh/2". */
export function endingsOf(text: string): Map<string, string> {
  const endings = new Map<string, string>();
  for (const kind of RULE_LISTS)
    for (const [index, value] of marksIn(text, kind, NAME)) {
      // Whoever edits the text may have added a word about it.
      const until = value.split(/\s/)[0]!;
      // A time that nobody understands must not end anything.
      if (!isNaN(Date.parse(until))) endings.set(`${kind}/${index}`, until);
    }
  return endings;
}

/** Sets or changes when the rule ends. undefined: it stays. */
export const setEnding = (
  text: string,
  path: (string | number)[],
  until: string | undefined,
): string => setMark(text, path, NAME, until);
