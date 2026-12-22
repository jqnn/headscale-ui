import {
  applyEdits,
  modify,
  parse,
  printParseErrorCode,
  type JSONPath,
  type ParseError,
} from "jsonc-parser";

/** Zugriffsregeln in HuJSON (JSON mit Kommentaren und Endkommas). */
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

export type PolicyError = { message: string; line: number; column: number };

const ERRORS: Record<string, string> = {
  InvalidSymbol: "Unbekanntes Zeichen",
  PropertyNameExpected: "Hier fehlt ein Name in Anführungszeichen",
  ValueExpected: "Hier fehlt ein Wert",
  ColonExpected: "Hier fehlt ein Doppelpunkt",
  CommaExpected: "Hier fehlt ein Komma",
  CloseBraceExpected: "Hier fehlt eine schließende Klammer }",
  CloseBracketExpected: "Hier fehlt eine schließende Klammer ]",
  EndOfFileExpected: "Nach dem Ende steht noch Text",
};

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
        message: ERRORS[code] ?? code,
        line: before.length,
        column: before.at(-1)!.length + 1,
      },
    };
  }
  if (!isObject(value))
    return {
      policy: {},
      error: {
        message: "Die Regeln müssen mit { beginnen",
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

/** Trennt "tag:server:22,443" in Ziel und Ports. */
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

export type Rule = {
  /** z. B. "acls/0" */
  id: string;
  kind: "acls" | "grants";
  index: number;
  src: string[];
  dst: Destination[];
  proto?: string;
  /** false: enthält Angaben, die nur in der Textansicht bearbeitbar sind. */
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
      simple: true,
    })),
    ...grants.map((rule, index): Rule => {
      const ip = strings(rule?.ip);
      return {
        id: `grants/${index}`,
        kind: "grants",
        index,
        src: strings(rule?.src),
        dst: strings(rule?.dst).map((target) => ({
          target,
          ports: ip.join(",") || "",
        })),
        simple:
          ip.length > 0 &&
          ip.every((entry) => !entry.includes(":")) &&
          !rule.app &&
          !rule.via &&
          !rule.srcPosture,
      };
    }),
  ];
}

const FORMAT = {
  formattingOptions: { insertSpaces: true, tabSize: 2, eol: "\n" },
};
const orEmpty = (text: string) => (text.trim() ? text : "{}\n");

export function setAt(text: string, path: JSONPath, value: unknown): string {
  const source = orEmpty(text);
  return applyEdits(source, modify(source, path, value, FORMAT));
}

export function removeAt(text: string, path: JSONPath): string {
  return setAt(text, path, undefined);
}

export function insertAt(text: string, path: JSONPath, value: unknown): string {
  const source = orEmpty(text);
  return applyEdits(
    source,
    modify(source, path, value, { ...FORMAT, isArrayInsertion: true }),
  );
}

export type RuleInput = { src: string[]; dst: Destination[] };

/** Ändert die Regel `id`, oder hängt eine neue an (`id` = null). */
export function updateRule(
  text: string,
  id: string | null,
  input: RuleInput,
): string {
  const { policy } = parsePolicy(text);
  const [kind, indexText] = id?.split("/") ?? [];

  if (kind === "grants") {
    const index = Number(indexText);
    // Ein grant hat eine Portliste für alle Ziele. Unterschiedliche Ports
    // werden deshalb zu mehreren grants.
    const byPorts = new Map<string, string[]>();
    for (const { target, ports } of input.dst) {
      const key = ports.trim() || "*";
      byPorts.set(key, [...(byPorts.get(key) ?? []), target]);
    }
    let next = text;
    [...byPorts].forEach(([ports, dst], offset) => {
      const grant: GrantRule = {
        src: input.src,
        dst,
        ip: ports.split(",").map((p) => p.trim()),
      };
      next =
        offset === 0
          ? setAt(next, ["grants", index], {
              ...policy.grants?.[index],
              ...grant,
            })
          : insertAt(next, ["grants", index + offset], grant);
    });
    return next;
  }

  const rule: AclRule = {
    action: "accept",
    ...(id ? policy.acls?.[Number(indexText)] : {}),
    src: input.src,
    dst: input.dst.map(joinDst),
  };
  if (id) return setAt(text, ["acls", Number(indexText)], rule);
  if (!Array.isArray(policy.acls)) return setAt(text, ["acls"], [rule]);
  return insertAt(text, ["acls", policy.acls.length], rule);
}

/** Ersetzt "mira@" überall, wo es als ganzer Eintrag oder vor Ports steht. */
export function renameSelector(text: string, from: string, to: string): string {
  const escaped = from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text.replace(new RegExp(`"${escaped}(?=[":])`, "g"), () => `"${to}`);
}

/**
 * Headscale lehnt Regeln mit Tags ab, die nicht unter tagOwners stehen. Das
 * trifft auch Tags, die ein Gerät längst trägt. Verwendete werden ergänzt.
 */
export function defineTags(text: string, tags: string[]): string {
  const { policy } = parsePolicy(text);
  const defined = policy.tagOwners ?? {};
  return tags
    .filter((tag) => !(tag in defined) && isUsed(policy, tag))
    .reduce((next, tag) => setAt(next, ["tagOwners", tag], []), text);
}

/** Kommt der Eintrag außerhalb seiner eigenen Definition vor? */
export function isUsed(policy: Policy, name: string): boolean {
  const { groups, tagOwners, hosts: _, ...rest } = policy;
  const lists = [
    ...Object.entries(groups ?? {}),
    ...Object.entries(tagOwners ?? {}),
  ].filter(([key]) => key !== name);
  const text = JSON.stringify([rest, lists.map(([, members]) => members)]);
  return text.includes(`"${name}"`) || text.includes(`"${name}:`);
}
