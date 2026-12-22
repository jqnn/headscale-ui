import { isMap, isScalar, type Scalar, type YAMLMap } from "yaml";

import { defaultOf, OPTIONS, pathOf } from "./catalog";
import { lines, parse, render, unknownKeys, write } from "./document";
import type { Generation } from "~/lib/headscale-types";

/** No longer exists from 0.29 on; Headscale does not start with it. */
const DROPPED_29 = ["oidc.expiry", "randomize_client_port"];

/** No longer exists from 0.30 on; Headscale does not start with it. */
const DROPPED = [
  "grpc_listen_addr",
  "grpc_allow_insecure",
  "database.gorm.prepare_stmt",
  "derp.auto_update_enabled",
  "oidc.client_secret_path",
];
/** Already ignored by 0.29; from 0.30 on they prevent startup. */
const IGNORED = [
  "derp.server.stun",
  "tuning.notifier_send_timeout",
  "changes_check_interval",
  "node_update_check_interval",
  "metrics_enabled",
  "oidc.namespace",
  "oidc.user",
  "tls_client_auth_mode",
];
/** 0.29 only warns about this name. But the value was intended. */
const LEGACY_TIMEOUT = "ephemeral_node_inactivity_timeout";

export type Upgrade = {
  text: string;
  /** Removed entries that Headscale was already ignoring. */
  ignored: string[];
  /** From 0.29 on, random ports are set in the access rules, not here. */
  randomPort: boolean;
};

const at = (path: string) => path.split(".");
const parent = (path: string) => at(path).slice(0, -1).join(".");
const isEmpty = (value: unknown) =>
  value === undefined || value === null || value === "";

const RENAMED = OPTIONS.flatMap((option) => {
  const [from, to] = [pathOf(option, "0.29"), pathOf(option, "0.30")];
  return from && to && from !== to ? [{ option, from, to }] : [];
});

/** Does the file still contain something this version does not start with? */
export function needsUpgrade(
  text: string,
  generation: Generation = "0.30",
): boolean {
  const doc = parse(text);
  if (doc.errors.length || !isMap(doc.contents)) return false;
  if (DROPPED_29.some((path) => doc.hasIn(at(path))))
    return generation === "0.29" || generation === "0.30";
  if (generation !== "0.30") return false;
  return [
    ...RENAMED.map((r) => r.from),
    ...DROPPED,
    ...IGNORED,
    LEGACY_TIMEOUT,
  ].some((path) => doc.hasIn(at(path)));
}

/** From 0.27 or 0.28 to 0.29. */
function to29(text: string): { text: string; randomPort: boolean } {
  const old = parse(text);
  const expiry: unknown = old.getIn(["oidc", "expiry"]);
  let next = text;
  if (!isEmpty(expiry) && isEmpty(old.getIn(["node", "expiry"])))
    next = write(next, ["node", "expiry"], expiry);
  for (const path of DROPPED_29) next = write(next, at(path), undefined);
  return {
    text: next,
    randomPort: old.get("randomize_client_port") === true,
  };
}

/** Rewrites an old config.yaml so that this version accepts it. */
export function upgrade(
  text: string,
  generation: Generation = "0.30",
): Upgrade {
  const first = to29(text);
  if (generation !== "0.30") {
    const timeout: unknown = parse(first.text).get(LEGACY_TIMEOUT);
    if (isEmpty(timeout)) return { ...first, ignored: [] };
    // 0.29 still reads the old name as well, but we only read the new one.
    const path = ["node", "ephemeral", "inactivity_timeout"];
    const moved = parse(first.text).hasIn(path)
      ? first.text
      : write(first.text, path, timeout);
    return {
      ...first,
      text: write(moved, [LEGACY_TIMEOUT], undefined),
      ignored: [],
    };
  }
  return { ...to30(first.text), randomPort: first.randomPort };
}

/**
 * Rewrites a config.yaml from 0.29 so that 0.30 accepts it and behaves the
 * same. Where 0.30 has a different default, the previous value is written to
 * the file explicitly.
 */
function to30(text: string): Omit<Upgrade, "randomPort"> {
  const old = parse(text);
  const get = (path: string): unknown => {
    const node = old.getIn(at(path), true);
    if (node === undefined || node === null) return undefined;
    return isScalar(node) ? node.value : (node as YAMLMap).toJS(old);
  };
  let next = text;
  const set = (path: string, value: unknown) => {
    next = write(next, at(path), value);
  };

  // New names may already be there if someone has started by hand.
  const unknown30 = new Set(unknownKeys(text, "0.30"));
  const ignored = unknownKeys(text, "0.29").filter(
    (key) =>
      unknown30.has(key) && key !== LEGACY_TIMEOUT && at(key)[0] !== "cli",
  );

  if (isEmpty(get("node.ephemeral.inactivity_timeout")))
    set("node.ephemeral.inactivity_timeout", get(LEGACY_TIMEOUT) ?? "120s");

  // If only one of the two ranges is there, new devices would otherwise get
  // both.
  const [v4, v6] = [get("prefixes.v4"), get("prefixes.v6")];
  if (isEmpty(v4) !== isEmpty(v6))
    set(isEmpty(v4) ? "prefixes.v4" : "prefixes.v6", "");
  if (get("derp.urls") === undefined) set("derp.urls", []);
  if (get("dns.magic_dns") === false && isEmpty(get("dns.base_domain")))
    set("dns.base_domain", "");
  // YAML reads 0770 as a number; 0.30 requires the text.
  const mode = old.getIn(["unix_socket_permission"], true);
  if (isScalar(mode) && typeof mode.value === "number")
    set("unix_socket_permission", mode.source ?? String(mode.value));

  const refresh =
    get("derp.auto_update_enabled") === true
      ? (get("derp.update_frequency") ?? "3h")
      : 0;

  // Everything under tls is created in one piece, where the first part of it
  // used to be. That way it stays with its comments.
  const tls: [string, unknown][] = [];
  for (const { option, from, to } of RENAMED) {
    const value = get(from);
    if (to.startsWith("tls.")) {
      if (
        !isEmpty(value) &&
        value !== defaultOf(option, "0.30") &&
        get(to) === undefined
      )
        tls.push([to, value]);
      continue;
    }
    if (value === undefined && !old.hasIn(at(from))) continue;
    const taken = old.hasIn(at(to));
    next =
      !taken && parent(from) === parent(to)
        ? rename(next, from, to)
        : write(next, at(from), undefined);
    if (option.inverted29 && typeof value === "boolean" && !taken)
      set(to, !value);
  }
  if (
    !isEmpty(get("tls_letsencrypt_hostname")) &&
    get("tls_letsencrypt_cache_dir") === undefined
  )
    tls.push(["tls.acme.cache_dir", "/var/www/.cache"]);
  next = writeTls(next, tls);
  for (const { from, to } of RENAMED)
    if (to.startsWith("tls.")) set(from, undefined);

  if (!old.hasIn(["derp", "refresh_interval"]))
    set("derp.refresh_interval", refresh);
  const secretFile = get("oidc.client_secret_path");
  if (typeof secretFile === "string" && secretFile) {
    if (!old.hasIn(["oidc", "client_secret"]))
      next = rename(next, "oidc.client_secret_path", "oidc.client_secret");
    if (isEmpty(get("oidc.client_secret")))
      set("oidc.client_secret", `file:${secretFile}`);
  }
  for (const path of [...DROPPED, ...IGNORED, LEGACY_TIMEOUT, ...ignored])
    set(path, undefined);

  return { text: next, ignored };
}

/** Replaces only the name. Value, comments and indentation stay. */
function rename(text: string, from: string, to: string): string {
  const doc = parse(text);
  const map = parent(from)
    ? doc.getIn(at(parent(from)), true)
    : (doc.contents as unknown);
  const key = isMap<Scalar>(map)
    ? map.items.find((p) => p.key.value === at(from).at(-1))?.key
    : undefined;
  if (!key?.range) return text;
  return (
    text.slice(0, key.range[0]) + at(to).at(-1)! + text.slice(key.range[1])
  );
}

function writeTls(text: string, values: [string, unknown][]): string {
  if (!values.length) return text;
  const doc = parse(text);
  const root = doc.contents as YAMLMap<Scalar, Scalar | null>;
  const first = root.items.find((pair) =>
    RENAMED.some((r) => r.to.startsWith("tls.") && r.from === pair.key.value),
  );
  if (root.flow || doc.has("tls") || !first)
    return values.reduce((t, [path, value]) => write(t, at(path), value), text);
  const tls: Record<string, unknown> = {};
  const acme: Record<string, unknown> = {};
  for (const [path, value] of values)
    (path.startsWith("tls.acme.") ? acme : tls)[at(path).at(-1)!] = value;
  if (Object.keys(acme).length) tls.acme = acme;
  const [start, end] = lines(text, first);
  return text.slice(0, start) + render("tls", tls, "") + text.slice(end);
}
