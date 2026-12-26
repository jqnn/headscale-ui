import {
  applyEdits,
  findNodeAtLocation,
  format,
  getNodeValue,
  modify,
  parse,
  parseTree,
  printParseErrorCode,
  stripComments,
  type JSONPath,
  type Node,
  type ParseError,
} from "jsonc-parser";

import { endingsOf, setEnding } from "./endings";

/** Access rules in HuJSON (JSON with comments and trailing commas). */
export type AclRule = {
  action?: string;
  proto?: string;
  src?: string[];
  dst?: string[];
};
export type GrantRule = {
  src?: string[];
  dst?: string[];
  ip?: string[];
  app?: Record<string, unknown>;
  via?: string[];
  srcPosture?: string[];
};
export type SshRule = {
  action?: string;
  src?: string[];
  dst?: string[];
  users?: string[];
  checkPeriod?: string;
};
export type Policy = {
  groups?: Record<string, string[]>;
  tagOwners?: Record<string, string[]>;
  hosts?: Record<string, string>;
  acls?: AclRule[];
  grants?: GrantRule[];
  ssh?: SshRule[];
  autoApprovers?: {
    routes?: Record<string, string[]>;
    exitNode?: string[];
  };
  [key: string]: unknown;
};

/** `code` is listed in the texts under `policyErrors.syntax`. */
export type PolicyError = { code: SyntaxCode; line: number; column: number };

const CODES = [
  "PropertyNameExpected",
  "ValueExpected",
  "ColonExpected",
  "CommaExpected",
  "CloseBraceExpected",
  "CloseBracketExpected",
  "EndOfFileExpected",
] as const;
type SyntaxCode = (typeof CODES)[number] | "InvalidSymbol" | "NotAnObject";

export function parsePolicy(text: string): {
  policy: Policy;
  error?: PolicyError;
} {
  if (!text.trim()) return { policy: {} };
  const errors: ParseError[] = [];
  const value = parse(text, errors, {
    allowTrailingComma: true,
  }) as unknown;
  const first = errors[0];
  if (first) {
    const before = text.slice(0, first.offset).split("\n");
    const code = printParseErrorCode(first.error);
    return {
      policy: isObject(value) ? value : {},
      error: {
        code: CODES.find((c) => c === code) ?? "InvalidSymbol",
        line: before.length,
        column: before.at(-1)!.length + 1,
      },
    };
  }
  if (!isObject(value))
    return {
      policy: {},
      error: {
        code: "NotAnObject",
        line: 1,
        column: 1,
      },
    };
  return { policy: value };
}

const isObject = (v: unknown): v is Policy =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

export type Destination = { target: string; ports: string };

/** Splits "tag:server:22,443" into destination and ports. */
export function splitDst(dst: string): Destination {
  const at = dst.lastIndexOf(":");
  if (at < 0) return { target: dst, ports: "*" };
  const target = dst.slice(0, at).replace(/^\[(.*)\]$/, "$1");
  return { target, ports: dst.slice(at + 1) };
}

export function joinDst({ target, ports }: Destination): string {
  const isIpv6 = /^[0-9a-f:]*:[0-9a-f:]*(\/\d+)?$/i.test(target);
  return `${isIpv6 ? `[${target}]` : target}:${ports.trim() || "*"}`;
}

/** Splits "tcp:443" from a grant; without a protocol, all apply. */
const splitIp = (entry: string) => {
  const at = entry.indexOf(":");
  return at < 0
    ? { proto: undefined, ports: entry }
    : { proto: entry.slice(0, at), ports: entry.slice(at + 1) };
};

/** Only these have ports. For all others Headscale requires "*". */
export const hasPorts = (proto: string | undefined) =>
  !proto || ["tcp", "udp", "sctp", "6", "17", "132"].includes(proto);

export type Rule = {
  /** e.g. "acls/0" */
  id: string;
  kind: "acls" | "grants";
  index: number;
  src: string[];
  dst: Destination[];
  proto?: string;
  /** Tags of the devices the traffic must go through. */
  via: string[];
  /** false: contains details that can only be edited in the text view. */
  simple: boolean;
  /** When the rule ends on its own. */
  until?: string;
};

export function listRules(
  policy: Policy,
  endings?: Map<string, string>,
): Rule[] {
  const acls = Array.isArray(policy.acls) ? policy.acls : [];
  const grants = Array.isArray(policy.grants) ? policy.grants : [];
  return [
    ...acls.map((rule, index): Rule => ({
      id: `acls/${index}`,
      kind: "acls",
      index,
      src: strings(rule?.src),
      dst: strings(rule?.dst).map(splitDst),
      proto: rule?.proto,
      via: [],
      simple: true,
      until: endings?.get(`acls/${index}`),
    })),
    ...grants.map((rule, index): Rule => {
      const ip = strings(rule?.ip).map(splitIp);
      const protos = new Set(ip.map((entry) => entry.proto));
      return {
        id: `grants/${index}`,
        kind: "grants",
        index,
        src: strings(rule?.src),
        dst: strings(rule?.dst).map((target) => ({
          target,
          ports:
            protos.size > 1
              ? strings(rule?.ip).join(",")
              : ip.map((entry) => entry.ports).join(","),
        })),
        proto: protos.size === 1 ? ip[0]!.proto : undefined,
        via: strings(rule?.via),
        simple: protos.size === 1 && !rule.app && !rule.srcPosture,
        until: endings?.get(`grants/${index}`),
      };
    }),
  ];
}

const FORMAT = {
  formattingOptions: { insertSpaces: true, tabSize: 2, eol: "\n" },
};
/** Uniformly indented. Comments and trailing commas stay. */
export const formatPolicy = (text: string) =>
  applyEdits(text, format(text, undefined, FORMAT.formattingOptions));

const orEmpty = (text: string) => (text.trim() ? text : "{}\n");

function nodeAt(text: string, path: JSONPath): Node | undefined {
  const tree = parseTree(text, [], { allowTrailingComma: true });
  return tree && findNodeAtLocation(tree, path);
}

export function setAt(text: string, path: JSONPath, value: unknown): string {
  const source = orEmpty(text);
  return applyEdits(source, modify(source, path, value, FORMAT));
}

/** Puts a new rule in the place of one. Comments inside it stay. */
export function replaceAt(
  text: string,
  path: JSONPath,
  value: Record<string, unknown>,
): string {
  const node = nodeAt(text, path);
  if (!node) return setAt(text, path, value);
  const source = text.slice(node.offset, node.offset + node.length);
  if (stripComments(source) === source) return setAt(text, path, value);
  const before = getNodeValue(node) as Record<string, unknown>;
  let next = text;
  for (const key of Object.keys(before))
    if (!(key in value)) next = removeAt(next, [...path, key]);
  for (const [key, part] of Object.entries(value))
    if (JSON.stringify(part) !== JSON.stringify(before[key]))
      next = setAt(next, [...path, key], part);
  return next;
}

/** Takes out the rules whose time is up, and says which ones. */
export function removeEnded(text: string, now: number) {
  const ended = [...endingsOf(text)]
    .filter(([, until]) => Date.parse(until) <= now)
    .map(([id]) => id);
  // From the end, so that the others keep their places until then.
  const next = [...ended].reverse().reduce((rest, id) => {
    const [kind, index] = id.split("/");
    return removeAt(rest, [kind!, Number(index)]);
  }, text);
  return { text: next, ended };
}

export function insertAt(text: string, path: JSONPath, value: unknown): string {
  const source = orEmpty(text);
  return applyEdits(
    source,
    modify(source, path, value, { ...FORMAT, isArrayInsertion: true }),
  );
}

/** Whitespace, comments and at most one comma: what is between two entries. */
const GAP = /\/\/[^\n]*|\/\*[^]*?\*\/|,|\n|[^\S\n]+/g;

/**
 * Where the text between two entries is divided: a comment on the same line
 * belongs to the entry before it, everything after that to the next one.
 */
function splitGap(gap: string, isLast: boolean) {
  const tokens = [...gap.matchAll(GAP)];
  const comma = tokens.findIndex(([token]) => token === ",");
  const start = comma < 0 ? 0 : tokens[comma]!.index + 1;
  const lineEnd = tokens.slice(comma + 1).find(([token]) => token === "\n");
  const end = lineEnd?.index ?? (isLast ? gap.trimEnd().length : start);
  const cut = Math.max(start, end);
  const before = comma < 0 ? "" : gap.slice(0, start - 1);
  return {
    comma: comma >= 0,
    tail: (before + gap.slice(start, cut)).trimEnd(),
    rest: gap.slice(cut),
  };
}

/** Notes of this interface (marks.ts) at the start are about the whole list. */
const NOTES =
  /^(?:\s*(?:\/\/[^\S\n]*headscale-ui:[^\n]*|\/\*\s*headscale-ui:[^]*?\*\/))+/;

type Entry = { space: string; lead: string; value: string; tail: string };

/** The entries of a list or an object, each with the comments that are its own. */
function takeApart(text: string, list: Node) {
  const items = list.children ?? [];
  const start = list.offset + 1;
  const end = list.offset + list.length - 1;
  const first = text.slice(start, items[0]!.offset);
  const notes = NOTES.exec(first)?.[0] ?? "";
  const opening = splitGap(first.slice(notes.length), false);
  let { rest } = opening;
  let comma = false;
  const entries = items.map((item, i): Entry => {
    const itemEnd = item.offset + item.length;
    const isLast = i === items.length - 1;
    const gap = splitGap(
      text.slice(itemEnd, isLast ? end : items[i + 1]!.offset),
      isLast,
    );
    // The space belongs to the place, not to the entry.
    const lead = rest.trimStart();
    const space = rest.slice(0, rest.length - lead.length);
    ({ rest, comma } = gap);
    return {
      space,
      lead,
      value: text.slice(item.offset, itemEnd),
      tail: gap.tail,
    };
  });
  return {
    before: text.slice(0, start),
    /** Notes, and a comment on the line where the list begins. */
    opening: notes + opening.tail,
    entries,
    /** Whether there is a comma after the last entry, too. */
    comma,
    closing: rest,
    after: text.slice(end),
  };
}

function putTogether(
  {
    before,
    opening,
    entries: places,
    comma,
    closing,
    after,
  }: ReturnType<typeof takeApart>,
  entries: Entry[],
): string {
  // A line comment must not swallow what follows it at its new place.
  const apart = (tail: string, space: string) =>
    tail.includes("//") && !space.includes("\n") ? `\n${space}` : space;
  const tails = [opening, ...entries.map(({ tail }) => tail)];
  return [
    before,
    opening,
    ...entries.map(
      ({ lead, value, tail }, i) =>
        apart(tails[i]!, places[i]!.space) +
        lead +
        value +
        (comma || i < entries.length - 1 ? "," : "") +
        tail,
    ),
    apart(tails.at(-1)!, closing),
    after,
  ].join("");
}

/** Moves an entry of a list. Comments stay with the entry they belong to. */
export function moveAt(
  text: string,
  path: JSONPath,
  from: number,
  to: number,
): string {
  const list = nodeAt(text, path);
  const items = list?.type === "array" ? (list.children ?? []) : [];
  if (!list || from === to || !items[from] || !items[to]) return text;
  const parts = takeApart(text, list);
  const order = [...parts.entries];
  order.splice(to, 0, ...order.splice(from, 1));
  return putTogether(parts, order);
}

/**
 * By hand instead of with `modify`: that garbles the text when the last entry
 * of a single-line list or a single one with a trailing comma is removed. The
 * comments of the entry go with it, those of its neighbors stay.
 */
export function removeAt(text: string, path: JSONPath): string {
  const value = nodeAt(text, path);
  const item = value?.parent?.type === "property" ? value.parent : value;
  const list = item?.parent;
  if (!list) return text;
  const parts = takeApart(text, list);
  const index = list.children!.indexOf(item);
  const rest = parts.entries.filter((_, i) => i !== index);
  // A paragraph of its own is not about this one entry, but a headline.
  const headline = /^[^]*\n[^\S\n]*\n/.exec(parts.entries[index]!.lead)?.[0];
  if (headline) {
    const next = rest[index];
    const indent = /[^\S\n]*$/.exec(parts.entries[index]!.space)![0];
    if (next) rest[index] = { ...next, lead: headline + indent + next.lead };
    else parts.closing = `\n${indent}${headline.trimEnd()}${parts.closing}`;
  }
  if (!rest.length && !headline && !parts.closing.trim()) parts.closing = "";
  return putTogether(parts, rest);
}

export type RuleInput = {
  src: string[];
  dst: Destination[];
  /** undefined: all protocols */
  proto?: string;
  via?: string[];
  /** When the rule ends on its own. undefined: never. */
  until?: string;
};

const without = <T extends object>(value: T | undefined, key: keyof T) => {
  const { [key]: _, ...rest } = value ?? ({} as T);
  return rest;
};

/** Changes the rule `id`, or appends a new one (`id` = null). */
export function updateRule(
  text: string,
  id: string | null,
  input: RuleInput,
): string {
  const { policy } = parsePolicy(text);
  const [kind, indexText] = id?.split("/") ?? [];
  const via = input.via?.length ? input.via : undefined;

  // Only a grant can prescribe a way.
  if (kind === "grants" || via) {
    const grants = Array.isArray(policy.grants) ? policy.grants : [];
    const replaces = kind === "grants";
    const index = replaces ? Number(indexText) : grants.length;
    // A grant has one list of ports for all destinations. Different ports
    // therefore become several grants.
    const byPorts = new Map<string, string[]>();
    for (const { target, ports } of input.dst) {
      const key = ports.trim() || "*";
      byPorts.set(key, [...(byPorts.get(key) ?? []), target]);
    }
    let next = text;
    if (id && !replaces) next = removeAt(next, ["acls", Number(indexText)]);
    if (!Array.isArray(policy.grants)) next = setAt(next, ["grants"], []);
    [...byPorts].forEach(([ports, dst], offset) => {
      const grant: GrantRule = {
        src: input.src,
        dst,
        ip: ports
          .split(",")
          .map((p) => (input.proto ? `${input.proto}:${p.trim()}` : p.trim())),
        ...(via ? { via } : {}),
      };
      const place = ["grants", index + offset];
      next =
        offset === 0 && replaces
          ? replaceAt(next, place, {
              ...without(grants[index], "via"),
              ...grant,
            })
          : insertAt(next, place, grant);
      next = setEnding(next, place, input.until);
    });
    return next;
  }

  const rule: AclRule = {
    action: "accept",
    ...(id ? without(policy.acls?.[Number(indexText)], "proto") : {}),
    ...(input.proto ? { proto: input.proto } : {}),
    src: input.src,
    dst: input.dst.map(joinDst),
  };
  const count = Array.isArray(policy.acls) ? policy.acls.length : null;
  const place = ["acls", id ? Number(indexText) : (count ?? 0)];
  const next = id
    ? replaceAt(text, place, rule)
    : count === null
      ? setAt(text, ["acls"], [rule])
      : insertAt(text, place, rule);
  return setEnding(next, place, input.until);
}

/** Replaces "mira@" wherever it is a whole entry or comes before ports. */
export function renameSelector(text: string, from: string, to: string): string {
  const escaped = from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.replace(new RegExp(`"${escaped}(?=[":])`, "g"), () => `"${to}`);
}

/**
 * Headscale rejects rules with tags that are not listed under tagOwners. This
 * also affects tags that a device has long been carrying. Used ones are added.
 */
export function defineTags(text: string, tags: string[]): string {
  const { policy } = parsePolicy(text);
  const defined = policy.tagOwners ?? {};
  return tags
    .filter((tag) => !(tag in defined) && isUsed(policy, tag))
    .reduce((next, tag) => setAt(next, ["tagOwners", tag], []), text);
}

/** A place in the rules that mentions a group, tag or named address. */
export type Use =
  | { kind: "rule"; id: string }
  | { kind: "ssh"; index: number }
  /** A ban, see bans.ts. */
  | { kind: "ban"; index: number }
  /** Automatic approval of a network. */
  | { kind: "route"; key: string }
  /** Automatic approval of exit nodes. */
  | { kind: "exit" }
  | { kind: "group" | "tag"; key: string }
  /** Can only be edited in the text view. `key` is the section. */
  | { kind: "text"; key: string };

/** Where the entry occurs outside its own definition. */
export function usesOf(
  policy: Policy,
  name: string,
  bans: { src: string[]; dst: string[] }[] = [],
): Use[] {
  const mentions = (value: unknown) => {
    const text = JSON.stringify(value) ?? "";
    return text.includes(`"${name}"`) || text.includes(`"${name}:`);
  };
  /** Keys under which `section` mentions the entry. */
  const keys = (section: object | undefined) =>
    Object.entries(section ?? {})
      .filter(([, value]) => mentions(value))
      .map(([key]) => key);

  const { groups, tagOwners, hosts: _, ...rest } = policy;
  const uses = keys(rest).flatMap((section): Use[] => {
    const value = rest[section];
    if (section === "autoApprovers") {
      const { routes, exitNode, ...others } = policy.autoApprovers!;
      return [
        ...keys(routes).map((key): Use => ({ kind: "route", key })),
        ...(mentions(exitNode) ? [{ kind: "exit" } as const] : []),
        ...(mentions(others) ? [{ kind: "text", key: section } as const] : []),
      ];
    }
    if (Array.isArray(value)) {
      if (section === "acls" || section === "grants")
        return keys(value).map((i) => ({
          kind: "rule",
          id: `${section}/${i}`,
        }));
      if (section === "ssh")
        return keys(value).map((i) => ({ kind: "ssh", index: Number(i) }));
    }
    return [{ kind: "text", key: section }];
  });
  const others = (section: object | undefined) =>
    keys(section).filter((key) => key !== name);
  return [
    ...uses,
    ...keys(bans).map((i): Use => ({ kind: "ban", index: Number(i) })),
    ...others(groups).map((key): Use => ({ kind: "group", key })),
    ...others(tagOwners).map((key): Use => ({ kind: "tag", key })),
  ];
}

export const isUsed = (policy: Policy, name: string) =>
  usesOf(policy, name).length > 0;
