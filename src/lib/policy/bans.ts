import { findNodeAtLocation, parseTree, visit } from "jsonc-parser";

import type { HsNode, HsUser } from "~/lib/headscale-types";
import { isExitRoute, isIp, parsePrefix } from "~/lib/ip";
import { personName, tagName } from "~/lib/nodes";
import { SERVICES } from "./describe";
import {
  covered,
  findWay,
  matchesUser,
  type Network,
  type Way,
} from "./evaluate";
import {
  joinDst,
  listRules,
  parsePolicy,
  removeAt,
  strings,
  type Policy,
} from "./model";

/**
 * Rules only ever allow something. A ban says what they must never allow, no
 * matter who changes them and why. It is a comment in the text, so that it
 * shares the fate of the rules: history, undo, renaming and backups.
 */
export type Ban = { src: string[]; dst: string[] };

export const sameBan = (a: Ban, b: Ban) =>
  JSON.stringify([a.src, a.dst]) === JSON.stringify([b.src, b.dst]);

const MARK = /^(?:\/\/|\/\*)\s*headscale-ui: never (\{.*\})/;
/** In tests written by this interface. They are made anew on every change. */
const TEST = "/* headscale-ui: ban */";
/** One of these tests, and the list if it has only been there for them. */
const WRITTEN =
  /\n {4}\{ \/\* headscale-ui: ban \*\/ "src":"[^"]*","deny":\[(?:"[^"]*",?)*\]\},/g;
const EMPTY = /,?\n {2}"tests": \[\n {2}\]/;

type Comment = { start: number; end: number; ban: Ban };

function commentsIn(text: string): Comment[] {
  const found: Comment[] = [];
  if (!text.includes("headscale-ui: never")) return found;
  visit(text, {
    onComment: (start, length) => {
      const json = MARK.exec(text.slice(start, start + length))?.[1];
      const ban = json && (parsePolicy(json).policy as Partial<Ban>);
      if (!ban) return;
      const [src, dst] = [strings(ban.src), strings(ban.dst)];
      if (src.length && dst.length)
        found.push({ start, end: start + length, ban: { src, dst } });
    },
  });
  return found;
}

export const bansOf = (text: string): Ban[] =>
  commentsIn(text).map(({ ban }) => ban);

/** Writes the bans at the top of the rules, in place of those before. */
export function setBans(text: string, bans: Ban[]): string {
  let next = text.trim() ? text : "{\n}\n";
  for (const { start, end } of commentsIn(next).reverse()) {
    const before = next.slice(0, start).replace(/[^\S\n]+$/, "");
    const after = next.slice(end);
    // The whole line goes, and what was only there to set it apart.
    next = before.endsWith("\n")
      ? before + after.replace(/^[^\S\n]*\n/, "")
      : before + after.replace(/^[^\S\n]+/, "");
  }
  const start = next.indexOf("{") + 1;
  const [head, body] = [next.slice(0, start), next.slice(start)];
  if (!bans.length) return head + body.replace(/^\n[^\S\n]*\n/, "\n");
  const lines = bans.map(
    ({ src, dst }) =>
      `  // headscale-ui: never ${JSON.stringify({ src, dst })}\n`,
  );
  // The blank line keeps them apart from the comment of whatever comes next.
  return `${head}\n${lines.join("")}\n${body.replace(/^[^\S\n]*\n(?:[^\S\n]*\n)?/, "")}`;
}

/** Devices that do not exist, so that a ban also covers those still to come. */
function imagine(policy: Policy, bans: Ban[], net: Network): Network {
  const nodes = new Map<string, HsNode>();
  const add = (id: string, name: string, over: Partial<HsNode>) =>
    nodes.set(id, { ...IMAGINED, id, name, ...over });
  const person = (user: HsUser) =>
    add(`?user/${user.id}`, personName(user), { owner: user });
  const tag = (name: string) =>
    add(`?${name}`, tagName(name), { tags: [name] });
  const tags = Object.keys(policy.tagOwners ?? {});
  const each = (selector: string) => {
    if (selector.startsWith("group:"))
      strings(policy.groups?.[selector]).forEach(each);
    else if (selector === "autogroup:member") net.users.forEach(person);
    else if (selector === "autogroup:tagged") tags.forEach(tag);
    else if (selector.startsWith("tag:")) tag(selector);
    else if (selector.includes("@"))
      net.users.filter((u) => matchesUser(selector, u)).forEach(person);
    else {
      const alias = policy.hosts?.[selector];
      const address = typeof alias === "string" ? alias : selector;
      if (parsePrefix(address) && !isExitRoute(address))
        add(`?${address}`, selector, {
          addresses: isIp(address) ? [address] : [],
          enabledRoutes: isIp(address) ? [] : [address],
        });
    }
  };
  for (const { src, dst } of bans) [...src, ...dst].forEach(each);
  return { users: net.users, nodes: [...net.nodes, ...nodes.values()] };
}

const IMAGINED: HsNode = {
  id: "",
  name: "",
  hostname: "",
  nodeKey: "",
  machineKey: "",
  addresses: [],
  online: false,
  lastSeen: null,
  created: "",
  expiry: null,
  expired: false,
  owner: null,
  tags: [],
  advertisedRoutes: [],
  enabledRoutes: [],
  registerMethod: "",
  os: null,
  clientVersion: null,
  updateAvailable: false,
  ephemeral: null,
  approved: true,
};

/** For every ban how the rules still allow it, or null. */
export function brokenBans(
  policy: Policy,
  bans: Ban[],
  net: Network,
): (Way | null)[] {
  if (!bans.length) return [];
  const wide = imagine(policy, bans, net);
  return bans.map(({ src, dst }) => findWay(policy, wide, src, dst));
}

const testsIn = (text: string) => {
  const tree = parseTree(text, [], { allowTrailingComma: true });
  const list = tree && findNodeAtLocation(tree, ["tests"]);
  return (list?.children ?? []).flatMap((test, i) =>
    text.slice(test.offset).startsWith(`{ ${TEST}`) ? [i] : [],
  );
};

/** The rules as people know them, without the tests made from bans. */
export function withoutTests(text: string): string {
  if (!text.includes(TEST)) return text;
  // As `withTests` has put them in, so that every other character stays.
  const next = text.replace(WRITTEN, "").replace(EMPTY, "");
  if (!next.includes(TEST)) return next;
  // Since then, someone has arranged the text anew.
  const rest = testsIn(next)
    .reverse()
    .reduce((left, i) => removeAt(left, ["tests", i]), next);
  const { tests } = parsePolicy(rest).policy;
  return Array.isArray(tests) && !tests.length
    ? removeAt(rest, ["tests"])
    : rest;
}

/** Enough to notice a ban that is broken, without endless lists. */
const LIMIT = { from: 200, to: 20, ports: 40 };

/** One port of everything that is allowed anywhere. */
function portsToTry(policy: Policy): string[] {
  const used = listRules(policy)
    .flatMap((rule) => rule.dst.flatMap((d) => d.ports.split(",")))
    .map((entry) => /(\d+)(-\d+)?$/.exec(entry.trim())?.[1]);
  const usual = SERVICES.flatMap((s) => s.ports.split(","));
  return [...new Set([...used, ...usual])]
    .filter((port) => port !== undefined)
    .slice(0, LIMIT.ports);
}

/** First one of each kind, then the rest, up to a sensible number. */
function sample(nodes: HsNode[], limit: number): HsNode[] {
  if (nodes.length <= limit) return nodes;
  const kinds = new Map(
    nodes.map((n) => [JSON.stringify([n.owner?.id, n.tags]), n]),
  );
  return [...new Set([...kinds.values(), ...nodes])].slice(0, limit);
}

/**
 * Adds tests from which Headscale (0.29 and later) sees for itself that a ban
 * is kept, even if someone changes the rules without this interface. It refuses
 * all rules if one of the tests is about something that does not exist, so
 * they only name what is there.
 */
export function withTests(text: string, bans: Ban[], net: Network): string {
  const clean = withoutTests(text);
  const { policy } = parsePolicy(clean);
  const ports = portsToTry(policy);
  const tests = bans.flatMap(({ src, dst }) => {
    const from = covered(policy, net, src).nodes.filter((n) => n.addresses[0]);
    return sample(from, LIMIT.from).flatMap((node) => {
      const targets = dst.flatMap((s) => targetsOf(s, node, policy, net));
      const deny = [...new Set(targets)].flatMap((target) =>
        ports.map((port) => joinDst({ target, ports: port })),
      );
      const test = JSON.stringify({ src: node.addresses[0], deny });
      return deny.length ? [`{ ${TEST} ${test.slice(1)}`] : [];
    });
  });
  if (!tests.length) return clean;
  const lines = tests.map((test) => `\n    ${test},`).join("");
  const insert = (at: number, what: string) =>
    clean.slice(0, at) + what + clean.slice(at);
  const root = parseTree(clean, [], { allowTrailingComma: true })!;
  const list = findNodeAtLocation(root, ["tests"]);
  if (list)
    return list.type === "array" ? insert(list.offset + 1, lines) : clean;
  const last = root.children?.at(-1);
  return insert(
    last ? last.offset + last.length : root.offset + 1,
    `${last ? "," : ""}\n  "tests": [${lines}\n  ]`,
  );
}

/** How a test can name this destination, seen from one device. */
function targetsOf(
  selector: string,
  from: HsNode,
  policy: Policy,
  net: Network,
): string[] {
  const { nodes } = covered(policy, net, [selector]);
  if (selector.startsWith("tag:")) return nodes.length ? [selector] : [];
  if (selector === "autogroup:tagged")
    return [...new Set(nodes.flatMap((n) => n.tags))];
  if (selector.startsWith("group:") || /@|^autogroup:/.test(selector))
    return sample(
      nodes.filter((n) => !from.owner || n.owner?.id !== from.owner.id),
      LIMIT.to,
    ).flatMap((n) => n.addresses.slice(0, 1));
  const alias = policy.hosts?.[selector];
  const address = typeof alias === "string" ? alias : selector;
  if (!parsePrefix(address)) return [];
  // A test only takes single addresses. The first one stands for the network.
  return [
    address
      .replace(/\/\d+$/, "")
      .replace(/\.0$/, ".1")
      .replace(/::$/, "::1"),
  ];
}
