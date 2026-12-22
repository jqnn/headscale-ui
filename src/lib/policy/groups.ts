import type { HsUser } from "~/lib/headscale-types";
import { userSelector } from "./describe";
import { matchesUser } from "./evaluate";
import { insertAt, parsePolicy, removeAt, setAt, strings } from "./model";
import type { Policy } from "./model";

export const groupName = (key: string) => key.replace(/^group:/, "");

/** Groups a person is in, no matter in which notation. */
export const groupsOf = (policy: Policy, user: HsUser): string[] =>
  Object.entries(policy.groups ?? {})
    .filter(([, members]) => strings(members).some((m) => matchesUser(m, user)))
    .map(([key]) => key);

/** Puts a person into exactly these groups. Creates new groups as needed. */
export function setGroups(text: string, user: HsUser, wanted: string[]) {
  const { policy } = parsePolicy(text);
  const current = groupsOf(policy, user);
  let next = text;
  for (const key of current.filter((k) => !wanted.includes(k))) {
    const members = policy.groups![key]!;
    for (let i = members.length - 1; i >= 0; i--)
      if (matchesUser(String(members[i]), user))
        next = removeAt(next, ["groups", key, i]);
  }
  for (const key of wanted.filter((k) => !current.includes(k))) {
    const members = policy.groups?.[key];
    next = members
      ? insertAt(next, ["groups", key, members.length], userSelector(user))
      : setAt(next, ["groups", key], [userSelector(user)]);
  }
  return next;
}
