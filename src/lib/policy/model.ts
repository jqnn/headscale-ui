import {
  applyEdits,
  findNodeAtLocation,
  format,
  modify,
  parse,
  parseTree,
  printParseErrorCode,
  type JSONPath,
  type ParseError,
} from "jsonc-parser";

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
};

export function listRules(policy: Policy): Rule[] {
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

export function setAt(text: string, path: JSONPath, value: unknown): string {
  const source = orEmpty(text);
  return applyEdits(source, modify(source, path, value, FORMAT));
}

/**
 * By hand instead of with `modify`: that garbles the text when the last entry
 * of a single-line list or a single one with a trailing comma is removed.
 */
export function removeAt(text: string, path: JSONPath): string {
  const tree = parseTree(text, [], { allowTrailingComma: true });
  const value = tree && findNodeAtLocation(tree, path);
  if (!value) return text;
  const item = value.parent?.type === "property" ? value.parent : value;
  const siblings = item.parent?.children ?? [];
  const index = siblings.indexOf(item);
  const next = siblings[index + 1];
  if (next) return text.slice(0, item.offset) + text.slice(next.offset);
  const end = item.offset + item.length;
  const previous = siblings[index - 1];
  // A comment after it belongs to the removed entry, and a trailing comma
  // has nothing left to separate without an entry before it.
  const tail = previous
    ? /^[ \t]*,?[ \t]*\/\/[^\n]*/.exec(text.slice(end))
    : /^\s*,/.exec(text.slice(end));
  return (
    text.slice(0, previous ? previous.offset + previous.length : item.offset) +
    text.slice(end + (tail?.[0].length ?? 0))
  );
}

export function insertAt(text: string, path: JSONPath, value: unknown): string {
  const source = orEmpty(text);
  return applyEdits(
    source,
    modify(source, path, value, { ...FORMAT, isArrayInsertion: true }),
  );
}

export type RuleInput = {
  src: string[];
  dst: Destination[];
  /** undefined: all protocols */
  proto?: string;
  via?: string[];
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
      next =
        offset === 0 && replaces
          ? setAt(next, ["grants", index], {
              ...without(grants[index], "via"),
              ...grant,
            })
          : insertAt(next, ["grants", index + offset], grant);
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
  if (id) return setAt(text, ["acls", Number(indexText)], rule);
  if (!Array.isArray(policy.acls)) return setAt(text, ["acls"], [rule]);
  return insertAt(text, ["acls", policy.acls.length], rule);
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
  /** Automatic approval of a network. */
  | { kind: "route"; key: string }
  /** Automatic approval of exit nodes. */
  | { kind: "exit" }
  | { kind: "group" | "tag"; key: string }
  /** Can only be edited in the text view. `key` is the section. */
  | { kind: "text"; key: string };

/** Where the entry occurs outside its own definition. */
export function usesOf(policy: Policy, name: string): Use[] {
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
    ...others(groups).map((key): Use => ({ kind: "group", key })),
    ...others(tagOwners).map((key): Use => ({ kind: "tag", key })),
  ];
}

export const isUsed = (policy: Policy, name: string) =>
  usesOf(policy, name).length > 0;
