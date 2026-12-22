import {
  Document,
  isCollection,
  isMap,
  isPair,
  isScalar,
  isSeq,
  parseDocument,
  visit,
  type Node,
  type Scalar,
  type YAMLMap,
} from "yaml";

import { plain } from "~/lib/format";
import type { Generation } from "~/lib/headscale-types";
import { contains, parsePrefix } from "~/lib/ip";
import { defaultOf, OPTION, OPTIONS, optionsFor, pathOf } from "./catalog";
import { missingField, PUBLIC_FIELDS } from "./dns-providers";
import { parseRecords, rejectedRecord, type DnsRecord } from "./records";

/** Steht überall dort, wo ein Geheimnis gesetzt ist, aber nicht gezeigt wird. */
export const HIDDEN = "••••••••";

export type Values = Record<string, { value: unknown; set: boolean }>;
/** Einstellung zu neuem Wert. `null` entfernt sie, dann gilt die Voreinstellung. */
export type Changes = Record<string, unknown>;
export type ConfigProblem = { key: string | null; message: string };

export const parse = (text: string) =>
  parseDocument(text, { keepSourceTokens: true, strict: true });

const isSecretPath = (path: string) =>
  path === "oidc.client_secret" ||
  path === "database.postgres.pass" ||
  path === "cli.api_key" ||
  (path.startsWith("dns.challenge.provider.") &&
    !PUBLIC_FIELDS.has(path.slice("dns.challenge.provider.".length)));

/** Ab 0.30 darf dort auch `file:<Pfad>` stehen. Der Pfad ist nicht geheim. */
const isSecret = (path: string, value: unknown) =>
  isSecretPath(path) &&
  value !== "" &&
  value != null &&
  !(typeof value === "string" && /^file:./.test(value));

const hideDeep = (path: string, value: unknown): unknown => {
  if (isSecret(path, value)) return HIDDEN;
  if (typeof value === "object" && value !== null && !Array.isArray(value))
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, hideDeep(`${path}.${k}`, v)]),
    );
  return value;
};

export function readValues(text: string, generation: Generation): Values {
  const doc = parse(text);
  const values: Values = {};
  for (const option of optionsFor(generation)) {
    const path = pathOf(option, generation)!;
    const raw = isMap(doc.contents) ? doc.getIn(path.split(".")) : undefined;
    const set = raw !== undefined && raw !== null;
    let value = set
      ? isCollection(raw)
        ? (raw.toJS(doc) as unknown)
        : raw
      : defaultOf(option, generation);
    if (set && generation === "0.29" && option.inverted29) value = !value;
    values[option.key] = { value: hideDeep(path, value), set };
  }
  return values;
}

/** Einträge der Datei, die der Katalog nicht kennt. */
export function unknownKeys(text: string, generation: Generation): string[] {
  const known = new Map(
    optionsFor(generation).map((o) => [pathOf(o, generation)!, o]),
  );
  const walk = (node: unknown, prefix: string): string[] => {
    if (!isMap(node)) return known.has(prefix) ? [] : [prefix];
    return node.items.flatMap((pair) => {
      const path = [prefix, String((pair.key as Scalar).value)]
        .filter(Boolean)
        .join(".");
      if (known.has(path)) return [];
      return isMap(pair.value) && pair.value.items.length
        ? walk(pair.value, path)
        : [path];
    });
  };
  const doc = parse(text);
  return isMap(doc.contents) ? walk(doc.contents, "") : [];
}

export function applyChanges(
  text: string,
  generation: Generation,
  changes: Changes,
): string {
  let next = text;
  for (const [key, input] of Object.entries(changes)) {
    if (key === "oidc" && input === null) {
      next = write(next, ["oidc"], undefined);
      continue;
    }
    const option = OPTION[key];
    const path = option && pathOf(option, generation);
    if (!path)
      throw new Error(
        `Headscale ${generation} kennt die Einstellung ${key} nicht.`,
      );
    if (input === HIDDEN) continue;
    const value =
      input === null
        ? undefined
        : generation === "0.29" && option.inverted29
          ? !input
          : restoreDeep(path, input, next);
    next = write(next, path.split("."), value);
  }
  return next;
}

/** Verdeckte Werte innerhalb einer Zuordnung kommen aus der Datei zurück. */
function restoreDeep(path: string, value: unknown, text: string): unknown {
  if (value === HIDDEN) return parse(text).getIn(path.split("."));
  if (typeof value === "object" && value !== null && !Array.isArray(value))
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [
        k,
        restoreDeep(`${path}.${k}`, v, text),
      ]),
    );
  return value;
}

/**
 * Schreibt einen Wert direkt in den Text, damit der Rest der Datei Zeichen für
 * Zeichen bleibt, wie er war. Die YAML-Bibliothek würde beim Ausgeben fremde
 * Kommentare umrücken; sie dient nur zum Gegenprüfen und als Rückfall.
 */
export function write(text: string, path: string[], value: unknown): string {
  const doc = parse(text);
  if (doc.errors.length)
    throw new Error("Die config.yaml ist kein gültiges YAML.");
  const expected = setInObject((doc.toJS() ?? {}) as Json, path, value);
  if (isDeepEqual(doc.toJS() ?? {}, expected)) return text;

  const spliced = splice(text, doc, path, value);
  if (spliced !== null) {
    const check = parse(spliced);
    if (!check.errors.length && isDeepEqual(check.toJS() ?? {}, expected))
      return spliced;
  }
  if (value === undefined) doc.deleteIn(path);
  else doc.setIn(path, value);
  return doc.toString({ lineWidth: 0 });
}

type Json = Record<string, unknown>;

const isDeepEqual = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

/** Kopie von `object` mit dem neuen Wert; leere Abschnitte fallen weg. */
function setInObject(object: Json, path: string[], value: unknown): Json {
  const [head, ...rest] = path as [string, ...string[]];
  const copy = { ...object };
  let next = value;
  if (rest.length) {
    const child = copy[head];
    if (value === undefined && (typeof child !== "object" || child === null))
      return copy;
    next = setInObject(
      typeof child === "object" && child !== null ? (child as Json) : {},
      rest,
      value,
    );
    if (value === undefined && Object.keys(next as Json).length === 0)
      next = undefined;
  }
  if (next === undefined) delete copy[head];
  else copy[head] = next;
  return copy;
}

function splice(
  text: string,
  doc: Document.Parsed,
  path: string[],
  value: unknown,
): string | null {
  const root = doc.contents;
  if (root !== null && (!isMap(root) || root.flow)) return null;

  const current = root
    ? (doc.getIn(path, true) as Node | undefined)
    : undefined;
  if (
    value !== undefined &&
    typeof value !== "object" &&
    isScalar(current) &&
    current.range &&
    current.range[1] > current.range[0]
  )
    return (
      text.slice(0, current.range[0]) +
      scalar(value, current) +
      text.slice(current.range[1])
    );

  // So tief wie möglich in vorhandene, eingerückte Abschnitte hinabsteigen.
  let map = root as YAMLMap<Scalar, Node | null> | null;
  let depth = 0;
  const parents: { map: YAMLMap<Scalar, Node | null>; pair: MapPair }[] = [];
  let pair: MapPair | undefined;
  while (map) {
    pair = map.items.find((p) => String(p.key.value) === path[depth]);
    if (!pair) break;
    parents.push({ map, pair });
    if (depth === path.length - 1) break;
    if (!isMap(pair.value) || pair.value.flow || !pair.value.items.length)
      break;
    map = pair.value as YAMLMap<Scalar, Node | null>;
    depth++;
  }

  if (value === undefined) {
    if (!pair) return text;
    let level = parents.length - 1;
    while (level > 0 && parents[level]!.map.items.length === 1) level--;
    const [start, end] = lines(text, parents[level]!.pair);
    return text.slice(0, start) + text.slice(end);
  }

  if (pair) {
    // Ersetzt den ganzen Eintrag, samt bisherigem Inhalt.
    const old =
      isMap(pair.value) || isSeq(pair.value)
        ? (pair.value.toJS(doc) as Json)
        : {};
    const rest = path.slice(depth + 1);
    const content = rest.length ? setInObject(old, rest, value) : value;
    const [start, end] = lines(text, pair);
    const indent = indentOf(text, pair);
    return (
      text.slice(0, start) +
      render(path[depth]!, content, indent) +
      text.slice(end)
    );
  }

  const content = path
    .slice(depth + 1)
    .reduceRight((inner, name) => ({ [name]: inner }), value);
  const last = map?.items.at(-1);
  if (!map || !last) {
    const gap = text === "" || text.endsWith("\n") ? "" : "\n";
    return text + gap + render(path[depth]!, content, "");
  }
  const indent = indentOf(text, last);
  const at =
    depth === 0
      ? text.length
      : afterComments(text, lines(text, last)[1], indent);
  const gap = at > 0 && text[at - 1] !== "\n" ? "\n" : "";
  return (
    text.slice(0, at) +
    gap +
    render(path[depth]!, content, indent) +
    text.slice(at)
  );
}

/** Kommentare direkt unter einem Eintrag gehören noch zu ihm. */
function afterComments(text: string, at: number, indent: string): number {
  while (text.startsWith(`${indent}#`, at)) {
    const newline = text.indexOf("\n", at);
    if (newline < 0) return text.length;
    at = newline + 1;
  }
  return at;
}

type MapPair = YAMLMap<Scalar, Node | null>["items"][number];

function indentOf(text: string, pair: MapPair): string {
  const start = pair.key.range![0];
  const line = text.lastIndexOf("\n", start - 1) + 1;
  return text.slice(line, start);
}

/** Bereich von der ersten bis zur letzten Zeile eines Eintrags. */
export function lines(text: string, pair: MapPair): [number, number] {
  const start = text.lastIndexOf("\n", pair.key.range![0] - 1) + 1;
  const newline = text.indexOf("\n", endOf(pair));
  return [start, newline < 0 ? text.length : newline + 1];
}

function endOf(pair: MapPair): number {
  const { key, value } = pair;
  if (!value?.range) return key.range![1];
  if (isCollection(value) && !value.flow) {
    const last = value.items.at(-1);
    if (last !== undefined) {
      if (isPair(last)) return endOf(last as MapPair);
      return endOf({ key, value: last } as MapPair);
    }
  }
  return Math.max(value.range[1], key.range![1]);
}

export function render(key: string, value: unknown, indent: string): string {
  return new Document(
    { [key]: value },
    {
      // Texte wie "0770" bleiben Texte, wenn andere Programme die Datei lesen.
      version: "1.1",
    },
  )
    .toString({ lineWidth: 0 })
    .replace(/^%YAML.*\n---\n/, "")
    .split("\n")
    .map((line) => (line ? indent + line : line))
    .join("\n");
}

function scalar(value: unknown, like: Scalar): string {
  if (typeof value !== "string") return String(value);
  if (like.type === "QUOTE_SINGLE") return `'${value.replaceAll("'", "''")}'`;
  const plain =
    like.type !== "QUOTE_DOUBLE" &&
    value !== "" &&
    parseDocument(`x: ${value}`).get("x") === value &&
    !/[#\n]|: /.test(value);
  return plain ? value : JSON.stringify(value);
}

function pathString(path: readonly unknown[]): string {
  return path
    .filter((n) => typeof n === "object" && n !== null && "key" in n)
    .map((n) => String((n as { key: Scalar }).key.value))
    .join(".");
}

/** Ersetzt Geheimnisse, damit der Text im Browser gezeigt werden kann. */
export function redact(text: string): string {
  const doc = parse(text);
  const cuts: [number, number, Scalar][] = [];
  visit(doc, {
    Scalar(key, node, path) {
      if (key === "key" || !node.range) return;
      if (isSecret(pathString(path), node.value))
        cuts.push([node.range[0], node.range[1], node]);
    },
  });
  return cuts
    .sort((a, b) => b[0] - a[0])
    .reduce(
      (out, [start, end, node]) =>
        out.slice(0, start) +
        (node.type === "QUOTE_SINGLE" ? `'${HIDDEN}'` : `"${HIDDEN}"`) +
        out.slice(end),
      text,
    );
}

/** Gegenstück zu `redact`: setzt nicht geänderte Geheimnisse wieder ein. */
export function restoreSecrets(edited: string, original: string): string {
  const doc = parse(edited);
  const source = parse(original);
  const cuts: [number, number, string][] = [];
  visit(doc, {
    Scalar(key, node, path) {
      if (key === "key" || node.value !== HIDDEN || !node.range) return;
      const at = pathString(path);
      const old = source.getIn(at.split("."), true);
      if (!isScalar(old) || !old.range)
        throw new Error(`Für ${at} gibt es kein gespeichertes Geheimnis.`);
      cuts.push([
        node.range[0],
        node.range[1],
        original.slice(old.range[0], old.range[1]),
      ]);
    },
  });
  return cuts
    .sort((a, b) => b[0] - a[0])
    .reduce(
      (out, [start, end, value]) =>
        out.slice(0, start) + value + out.slice(end),
      edited,
    );
}

// --- Prüfung ---------------------------------------------------------------

const DURATION = /^-?(0|(\d+(\.\d+)?(ns|us|µs|ms|s|m|h|d|w|y))+)$/;
const V4_RANGE = parsePrefix("100.64.0.0/10")!;
const V6_RANGE = parsePrefix("fd7a:115c:a1e0::/48")!;

const isUrl = (text: string) => {
  try {
    return /^https?:$/.test(new URL(text).protocol);
  } catch {
    return false;
  }
};
const isDomain = (text: string) =>
  /^(?=.{1,253}$)([a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9])?)(\.[a-z0-9_]([a-z0-9_-]{0,61}[a-z0-9])?)*$/i.test(
    text,
  );
const isEmail = (text: string) => /^[^\s@]+@[^\s@]+$/.test(text);

/** Prüft einen einzelnen Wert. Gibt den Fehler zurück, oder null. */
export function checkValue(key: string, value: unknown): string | null {
  const option = OPTION[key];
  if (!option || value === HIDDEN || value === null || value === "")
    return null;
  const text = plain(value);
  switch (option.type) {
    case "bool":
      return typeof value === "boolean"
        ? null
        : "Hier geht nur true oder false.";
    case "number":
      return typeof value === "number" && Number.isInteger(value) && value >= 0
        ? null
        : "Gib eine ganze Zahl ein.";
    case "duration":
      return DURATION.test(text)
        ? null
        : "Gib eine Dauer an, zum Beispiel 30m, 12h oder 180d.";
    case "url":
      return isUrl(text)
        ? null
        : "Die Adresse muss mit http:// oder https:// beginnen.";
    case "email":
      return isEmail(text) ? null : "Das ist keine E-Mail-Adresse.";
    case "ip":
      return parsePrefix(text) && !text.includes("/")
        ? null
        : "Das ist keine IP-Adresse.";
    case "address":
      return /^(\[[0-9a-f:]+\]|[^\s:]*):([1-9]\d{0,4}|[a-z]+)$/i.test(text)
        ? null
        : "Gib Adresse und Port an, zum Beispiel 0.0.0.0:8080.";
    case "cidr": {
      const prefix = parsePrefix(text);
      if (!prefix || !text.includes("/"))
        return "Gib einen Bereich an, zum Beispiel 100.64.0.0/10.";
      if (key === "prefixes.v4" && !contains(V4_RANGE, prefix))
        return "Der Bereich muss innerhalb von 100.64.0.0/10 liegen.";
      if (key === "prefixes.v6" && !contains(V6_RANGE, prefix))
        return "Der Bereich muss innerhalb von fd7a:115c:a1e0::/48 liegen.";
      return null;
    }
    case "select":
      return option.options?.some((o) => o.value === text) ||
        (key === "database.type" && text === "sqlite3") ||
        (key === "log.level" && ["fatal", "panic", "disabled"].includes(text))
        ? null
        : `${text} ist hier nicht möglich.`;
    case "list": {
      if (!Array.isArray(value)) return "Hier wird eine Liste erwartet.";
      for (const entry of value) {
        const problem = checkItem(option.item, String(entry));
        if (problem) return problem;
      }
      return null;
    }
    default:
      return null;
  }
}

export function checkItem(
  kind: string | undefined,
  entry: string,
): string | null {
  switch (kind) {
    case "ip-or-url":
      return (parsePrefix(entry) && !entry.includes("/")) || isUrl(entry)
        ? null
        : `${entry} ist weder eine IP-Adresse noch eine https-Adresse.`;
    case "cidr":
      return parsePrefix(entry) ? null : `${entry} ist kein Adressbereich.`;
    case "url":
      return isUrl(entry) ? null : `${entry} ist keine Webadresse.`;
    case "email":
      return isEmail(entry) ? null : `${entry} ist keine E-Mail-Adresse.`;
    case "domain":
      return isDomain(entry) ? null : `${entry} ist keine Domain.`;
    default:
      return entry.trim() ? null : "Leere Einträge sind nicht möglich.";
  }
}

export function checkRecord(record: DnsRecord): string | null {
  if (!isDomain(record.name))
    return `${record.name || "Der Name"} ist kein gültiger Name.`;
  if (record.type !== "A" && record.type !== "AAAA")
    return rejectedRecord(record);
  const prefix = parsePrefix(record.value);
  if (!prefix || record.value.includes("/"))
    return `${record.value || "Das Ziel"} ist keine IP-Adresse.`;
  if ((record.type === "A") !== (prefix.family === "ipv4"))
    return `${record.name}: Der Typ ${record.type} passt nicht zur Adresse.`;
  return null;
}

/** Fängt die Fehler ab, an denen Headscale sonst beim Start scheitern würde. */
export function validate(
  text: string,
  generation: Generation,
): ConfigProblem[] {
  const doc = parse(text);
  const broken = doc.errors[0];
  if (broken) {
    const line = broken.linePos?.[0].line;
    return [
      {
        key: null,
        message: `Kein gültiges YAML${line ? ` in Zeile ${line}` : ""}: ${broken.message.replace(/ at line \d+, column \d+:[\s\S]*$/, "")}`,
      },
    ];
  }
  const values = readValues(text, generation);
  const get = <T>(key: string) => values[key]?.value as T;
  const problems: ConfigProblem[] = [];
  const add = (key: string, message: string) => {
    if (!problems.some((p) => p.key === key)) problems.push({ key, message });
  };

  for (const { key } of OPTIONS) {
    const entry = values[key];
    if (!entry?.set) continue;
    const problem = checkValue(key, entry.value);
    if (problem) add(key, problem);
  }

  const serverUrl = get<string>("server_url");
  if (!serverUrl)
    add("server_url", "Headscale braucht eine öffentliche Adresse.");
  const host = isUrl(serverUrl ?? "") ? new URL(serverUrl).hostname : "";

  const baseDomain = get<string>("dns.base_domain");
  if (get("dns.magic_dns") && !baseDomain)
    add("dns.base_domain", "Lege fest, worauf die Gerätenamen enden sollen.");
  if (baseDomain) {
    if (!isDomain(baseDomain)) add("dns.base_domain", "Das ist keine Domain.");
    else if (host === baseDomain || host.endsWith(`.${baseDomain}`))
      add(
        "dns.base_domain",
        `Die Headscale-Adresse ${host} darf nicht unter dieser Domain liegen. Nimm eine andere.`,
      );
  }
  // Nur 0.29 verweigert den Start, 0.30 lässt den Geräten dann ihr eigenes DNS.
  if (
    generation === "0.29" &&
    get("dns.override_local_dns") &&
    !get<string[]>("dns.nameservers.global").length
  )
    add(
      "dns.nameservers.global",
      "Gib mindestens einen DNS-Server an, oder lass den Geräten ihre eigenen.",
    );
  const records = parseRecords(get("dns.extra_records") ?? undefined)?.records;
  if (records) {
    const bad = records.map(rejectedRecord).find(Boolean);
    if (bad) add("dns.extra_records", bad);
    if (records.length && get("dns.extra_records_path"))
      add(
        "dns.extra_records_path",
        "Eigene Namen stehen entweder in der config.yaml oder in einer Datei, nicht in beiden.",
      );
  }
  if (get("dns.certificates.enabled")) {
    if (!get("dns.magic_dns"))
      add(
        "dns.certificates.enabled",
        "Dafür müssen Geräte über ihren Namen erreichbar sein.",
      );
    if (!get<Record<string, unknown>>("dns.challenge.provider")?.name)
      add(
        "dns.challenge.provider",
        "Für Zertifikate brauchst du einen DNS-Anbieter.",
      );
  }
  const missing = missingField(get("dns.challenge.provider"));
  if (missing) add("dns.challenge.provider", `Die Angabe „${missing}“ fehlt.`);

  if (get("derp.server.enabled")) {
    if (!serverUrl?.startsWith("https://"))
      add(
        "derp.server.enabled",
        "Ein eigenes Relay braucht eine öffentliche Adresse mit https://.",
      );
    if (!get("derp.server.stun_listen_addr"))
      add(
        "derp.server.stun_listen_addr",
        "Gib den STUN-Port an, zum Beispiel 0.0.0.0:3478.",
      );
    if (!get<number>("derp.server.region_id"))
      add("derp.server.region_id", "Gib eine Nummer an, zum Beispiel 999.");
    if (!get("derp.server.private_key_path"))
      add(
        "derp.server.private_key_path",
        "Gib an, wo der Schlüssel liegen soll.",
      );
  }

  if (get("oidc.issuer")) {
    if (!get("oidc.client_id")) add("oidc.client_id", "Die Client-ID fehlt.");
    if (!get("oidc.client_secret") && !get("oidc.client_secret_path"))
      add("oidc.client_secret", "Das Client-Secret fehlt.");
    if (!get<string[]>("oidc.scope").includes("openid"))
      add("oidc.scope", "openid muss dabei sein.");
  }

  const [cert, key] = [
    get<string>("tls.cert_path"),
    get<string>("tls.key_path"),
  ];
  if (cert && !key) add("tls.key_path", "Zum Zertifikat fehlt der Schlüssel.");
  if (key && !cert) add("tls.cert_path", "Zum Schlüssel fehlt das Zertifikat.");
  if (cert && get("tls.acme.hostname"))
    add(
      "tls.acme.hostname",
      "Nimm entweder Let’s Encrypt oder ein eigenes Zertifikat.",
    );
  if (generation === "0.29" && get("tls.acme.challenge_type") === "DNS-01")
    add("tls.acme.challenge_type", "DNS-01 gibt es erst ab Headscale 0.30.");

  if (!get("prefixes.v4") && !get("prefixes.v6"))
    add("prefixes.v4", "Mindestens ein Adressbereich ist nötig.");

  return problems;
}

/**
 * Probleme, die eine Änderung aufhalten. Was schon vorher in der Datei fehlte,
 * zählt nicht: Es kommt dann aus einer HEADSCALE_…-Variable, die wir nicht
 * sehen. Headscale prüft das bei sich selbst noch einmal.
 */
export function blockingProblems(
  before: string,
  after: string,
  generation: Generation,
): ConfigProblem[] {
  const problems = validate(after, generation);
  if (!problems.length || parse(before).errors.length) return problems;
  const values = readValues(before, generation);
  const known = validate(before, generation);
  return problems.filter(
    ({ key, message }) =>
      !key ||
      // Beim Anbieter kann auch nur eine einzelne Angabe von dort kommen.
      !(isMissing(values[key]?.value) || key === "dns.challenge.provider") ||
      !known.some((k) => k.key === key && k.message === message),
  );
}

const isMissing = (value: unknown) =>
  value === undefined || value === null || value === "";
