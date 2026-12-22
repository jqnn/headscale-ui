import type { Messages } from "~/i18n";
import { atLeast, type Generation } from "~/lib/headscale-types";

/**
 * Every setting of config.yaml. `key` is the name from 0.30 on. If it had a
 * different name up to 0.29, that is in `v29`; `null` means it does not exist
 * there. `since` and `until` limit what came after 0.27 or was dropped before
 * 0.30. The texts are in `src/i18n/messages` under `options`, per language.
 */
export type OptionType =
  | "bool"
  | "text"
  | "url"
  | "email"
  | "address"
  | "path"
  | "number"
  | "duration"
  | "select"
  | "secret"
  | "ip"
  | "cidr"
  | "list"
  | "map";

export type Option = {
  key: string;
  type: OptionType;
  section: SectionId;
  group: OptionGroup | null;
  default?: unknown;
  /** Default up to 0.29, if different. */
  default29?: unknown;
  /** First and last version that knows it. */
  since?: Generation;
  until?: Generation;
  /** Name up to 0.28, if different from 0.29. */
  v28?: string;
  v29?: string | null;
  v30?: string | null;
  /** Up to 0.29 the value means the opposite. */
  inverted29?: boolean;
  options?: string[];
  placeholder?: string;
  /** List: check for each entry. */
  item?: "ip-or-url" | "cidr" | "url" | "email" | "domain" | "text";
  /** Warning shown before applying: text under `risks`. */
  risk?: keyof Messages["risks"];
  /** Only shown under "Rarely used". */
  rare?: boolean;
};

export type OptionGroup = keyof Messages["optionGroups"];

export type SectionId =
  "dns" | "oidc" | "server" | "addresses" | "relays" | "devices" | "system";

/** Pages that consist only of the catalog. */
export const SECTIONS = [
  "server",
  "addresses",
  "relays",
  "devices",
  "system",
] as const;
export type Section = (typeof SECTIONS)[number];

export const OPTIONS: Option[] = [
  // --- DNS ---------------------------------------------------------------
  {
    key: "dns.magic_dns",
    type: "bool",
    default: true,
    section: "dns",
    group: null,
  },
  {
    key: "dns.base_domain",
    type: "text",
    default: "tailnet.internal",
    default29: "",
    section: "dns",
    group: null,
  },
  {
    key: "dns.override_local_dns",
    type: "bool",
    default: true,
    section: "dns",
    group: null,
  },
  {
    key: "dns.nameservers.global",
    type: "list",
    item: "ip-or-url",
    default: [],
    section: "dns",
    group: null,
  },
  {
    key: "dns.nameservers.split",
    type: "map",
    default: {},
    section: "dns",
    group: null,
  },
  {
    key: "dns.search_domains",
    type: "list",
    item: "domain",
    default: [],
    section: "dns",
    group: null,
  },
  {
    key: "dns.extra_records",
    type: "map",
    default: [],
    section: "dns",
    group: null,
  },
  {
    key: "dns.extra_records_path",
    type: "path",
    default: "",
    section: "dns",
    group: null,
  },
  {
    key: "dns.certificates.enabled",
    type: "bool",
    default: false,
    v29: null,
    section: "dns",
    group: "certificates",
  },
  {
    key: "dns.certificates.zone",
    type: "text",
    default: "",
    v29: null,
    section: "dns",
    group: "certificates",
    placeholder: "example.com",
  },
  {
    key: "dns.challenge.provider",
    type: "map",
    default: {},
    v29: null,
    section: "dns",
    group: "certificates",
  },
  {
    key: "dns.challenge.propagation_timeout",
    type: "duration",
    default: "2m",
    v29: null,
    section: "dns",
    group: "certificates",
    rare: true,
  },
  {
    key: "dns.challenge.resolvers",
    type: "list",
    item: "text",
    default: ["9.9.9.9:53", "149.112.112.112:53"],
    v29: null,
    section: "dns",
    group: "certificates",
    rare: true,
  },

  // --- Sign-in (OIDC) ------------------------------------------------------
  {
    key: "oidc.issuer",
    type: "url",
    default: "",
    section: "oidc",
    group: "connection",
    placeholder: "https://login.example.com",
  },
  {
    key: "oidc.client_id",
    type: "text",
    default: "",
    section: "oidc",
    group: "connection",
  },
  {
    key: "oidc.client_secret",
    type: "secret",
    default: "",
    section: "oidc",
    group: "connection",
  },
  {
    key: "oidc.client_secret_path",
    type: "path",
    default: "",
    v29: "oidc.client_secret_path",
    v30: null,
    section: "oidc",
    group: "connection",
    rare: true,
  },
  {
    key: "oidc.allowed_domains",
    type: "list",
    item: "domain",
    default: [],
    section: "oidc",
    group: "who",
    placeholder: "example.com",
  },
  {
    key: "oidc.allowed_emails",
    v29: "oidc.allowed_users",
    type: "list",
    item: "email",
    default: [],
    section: "oidc",
    group: "who",
    placeholder: "name@example.com",
  },
  {
    key: "oidc.allowed_groups",
    type: "list",
    item: "text",
    default: [],
    section: "oidc",
    group: "who",
    placeholder: "headscale",
  },
  {
    key: "oidc.require_verified_email",
    since: "0.28",
    v29: "oidc.email_verified_required",
    type: "bool",
    default: true,
    section: "oidc",
    group: "who",
  },
  {
    key: "oidc.pkce.enabled",
    type: "bool",
    default: false,
    section: "oidc",
    group: "security",
  },
  {
    key: "oidc.require_provider_at_startup",
    v29: "oidc.only_start_if_oidc_is_available",
    type: "bool",
    default: true,
    section: "oidc",
    group: "security",
  },
  {
    key: "oidc.use_expiry_from_token",
    type: "bool",
    default: false,
    section: "oidc",
    group: "security",
  },
  {
    key: "oidc.pkce.method",
    type: "select",
    default: "S256",
    options: ["S256", "plain"],
    section: "oidc",
    group: "security",
    rare: true,
  },
  {
    key: "oidc.scope",
    type: "list",
    item: "text",
    default: ["openid", "profile", "email"],
    section: "oidc",
    group: "security",
    rare: true,
  },
  {
    key: "oidc.extra_params",
    type: "map",
    default: {},
    section: "oidc",
    group: "security",
    rare: true,
  },

  // --- Server and HTTPS --------------------------------------------------
  {
    key: "server_url",
    type: "url",
    default: "",
    section: "server",
    group: "address",
    placeholder: "https://headscale.example.com",
    risk: "serverUrl",
  },
  {
    key: "listen_addr",
    type: "address",
    default: "0.0.0.0:8080",
    default29: "",
    section: "server",
    group: "address",
    risk: "listen",
  },
  {
    key: "trusted_proxies",
    since: "0.29",
    type: "list",
    item: "cidr",
    default: [],
    section: "server",
    group: "address",
    placeholder: "172.16.0.0/12",
  },
  {
    key: "tls.acme.hostname",
    v29: "tls_letsencrypt_hostname",
    type: "text",
    default: "",
    section: "server",
    group: "https",
    placeholder: "headscale.example.com",
    risk: "listen",
  },
  {
    key: "tls.acme.email",
    v29: "acme_email",
    type: "email",
    default: "",
    section: "server",
    group: "https",
  },
  {
    key: "tls.acme.challenge_type",
    v29: "tls_letsencrypt_challenge_type",
    type: "select",
    default: "HTTP-01",
    options: ["HTTP-01", "TLS-ALPN-01", "DNS-01"],
    section: "server",
    group: "https",
  },
  {
    key: "tls.cert_path",
    v29: "tls_cert_path",
    type: "path",
    default: "",
    section: "server",
    group: "https",
    risk: "listen",
  },
  {
    key: "tls.key_path",
    v29: "tls_key_path",
    type: "path",
    default: "",
    section: "server",
    group: "https",
    risk: "listen",
  },
  {
    key: "tls.acme.http_listen_addr",
    v29: "tls_letsencrypt_listen",
    type: "text",
    default: ":http",
    section: "server",
    group: "https",
    rare: true,
  },
  {
    key: "tls.acme.url",
    v29: "acme_url",
    type: "url",
    default: "",
    default29: "https://acme-v02.api.letsencrypt.org/directory",
    section: "server",
    group: "https",
    rare: true,
  },
  {
    key: "tls.acme.cache_dir",
    v29: "tls_letsencrypt_cache_dir",
    type: "path",
    default: "/var/lib/headscale/cache",
    default29: "/var/www/.cache",
    section: "server",
    group: "https",
    rare: true,
  },
  {
    key: "metrics_listen_addr",
    type: "address",
    default: "",
    section: "server",
    group: "endpoints",
    rare: true,
  },
  {
    key: "grpc_listen_addr",
    v29: "grpc_listen_addr",
    v30: null,
    type: "address",
    default: ":50443",
    section: "server",
    group: "endpoints",
    rare: true,
  },
  {
    key: "grpc_allow_insecure",
    v29: "grpc_allow_insecure",
    v30: null,
    type: "bool",
    default: false,
    section: "server",
    group: "endpoints",
    rare: true,
  },
  {
    key: "unix_socket",
    type: "path",
    default: "/var/run/headscale/headscale.sock",
    section: "server",
    group: "endpoints",
    rare: true,
  },
  {
    key: "unix_socket_permission",
    type: "text",
    default: "0770",
    section: "server",
    group: "endpoints",
    rare: true,
  },
  {
    key: "api.cors.allowed_origins",
    v29: null,
    type: "list",
    item: "url",
    default: [],
    section: "server",
    group: "endpoints",
    rare: true,
  },
  {
    key: "api.rate_limit.requests",
    v29: null,
    type: "number",
    default: 100,
    section: "server",
    group: "endpoints",
    rare: true,
  },
  {
    key: "api.rate_limit.window",
    v29: null,
    type: "duration",
    default: "10s",
    section: "server",
    group: "endpoints",
    rare: true,
  },

  // --- Address ranges ----------------------------------------------------
  {
    key: "prefixes.v4",
    type: "cidr",
    default: "100.64.0.0/10",
    default29: "",
    section: "addresses",
    group: null,
    placeholder: "100.64.0.0/10",
    risk: "prefix",
  },
  {
    key: "prefixes.v6",
    type: "cidr",
    default: "fd7a:115c:a1e0::/48",
    default29: "",
    section: "addresses",
    group: null,
    placeholder: "fd7a:115c:a1e0::/48",
    risk: "prefix",
  },
  {
    key: "prefixes.allocation",
    type: "select",
    default: "sequential",
    options: ["sequential", "random"],
    section: "addresses",
    group: null,
  },

  // --- Relays ------------------------------------------------------------
  {
    key: "derp.urls",
    type: "list",
    item: "url",
    default: ["https://controlplane.tailscale.com/derpmap/default"],
    default29: [],
    section: "relays",
    group: "externalRelays",
  },
  {
    key: "derp.paths",
    type: "list",
    item: "text",
    default: [],
    section: "relays",
    group: "externalRelays",
  },
  {
    key: "derp.auto_update_enabled",
    v29: "derp.auto_update_enabled",
    v30: null,
    type: "bool",
    default: false,
    section: "relays",
    group: "externalRelays",
  },
  {
    key: "derp.refresh_interval",
    v29: "derp.update_frequency",
    type: "duration",
    default: "3h",
    default29: "",
    section: "relays",
    group: "externalRelays",
  },
  {
    key: "derp.server.enabled",
    type: "bool",
    default: false,
    section: "relays",
    group: "ownRelay",
  },
  {
    key: "derp.server.region_name",
    type: "text",
    default: "",
    section: "relays",
    group: "ownRelay",
  },
  {
    key: "derp.server.region_code",
    type: "text",
    default: "",
    section: "relays",
    group: "ownRelay",
  },
  {
    key: "derp.server.region_id",
    type: "number",
    default: 0,
    section: "relays",
    group: "ownRelay",
    placeholder: "999",
  },
  {
    key: "derp.server.stun_listen_addr",
    type: "address",
    default: "",
    section: "relays",
    group: "ownRelay",
    placeholder: "0.0.0.0:3478",
  },
  {
    key: "derp.server.ipv4",
    type: "ip",
    default: "",
    section: "relays",
    group: "ownRelay",
  },
  {
    key: "derp.server.ipv6",
    type: "ip",
    default: "",
    section: "relays",
    group: "ownRelay",
  },
  {
    key: "derp.server.verify_clients",
    type: "bool",
    default: true,
    section: "relays",
    group: "ownRelay",
  },
  {
    key: "derp.server.private_key_path",
    type: "path",
    default: "",
    section: "relays",
    group: "ownRelay",
    placeholder: "/var/lib/headscale/derp_server_private.key",
  },
  {
    key: "derp.server.add_region_to_map",
    v29: "derp.server.automatically_add_embedded_derp_region",
    type: "bool",
    default: true,
    section: "relays",
    group: "ownRelay",
    rare: true,
  },

  // --- Device behavior ---------------------------------------------------
  {
    key: "node.device_approval",
    v29: null,
    type: "bool",
    default: false,
    section: "devices",
    group: "joining",
  },
  {
    key: "node.expiry",
    since: "0.29",
    type: "duration",
    default: "0s",
    default29: "0",
    section: "devices",
    group: "joining",
    placeholder: "180d",
  },
  {
    key: "node.ephemeral.inactivity_timeout",
    v28: "ephemeral_node_inactivity_timeout",
    type: "duration",
    default: "30m",
    default29: "120s",
    section: "devices",
    group: "joining",
  },
  {
    key: "oidc.expiry",
    until: "0.28",
    type: "duration",
    default: "180d",
    section: "devices",
    group: "joining",
    placeholder: "180d",
  },
  {
    key: "randomize_client_port",
    until: "0.28",
    type: "bool",
    default: false,
    section: "devices",
    group: "features",
  },
  {
    key: "taildrop.enabled",
    since: "0.28",
    type: "bool",
    default: true,
    section: "devices",
    group: "features",
  },
  {
    key: "auto_update.enabled",
    since: "0.29",
    type: "bool",
    default: false,
    section: "devices",
    group: "features",
  },
  {
    key: "logtail.enabled",
    type: "bool",
    default: false,
    section: "devices",
    group: "features",
  },
  {
    key: "auto_update.check_client_versions",
    v29: null,
    type: "bool",
    default: true,
    section: "devices",
    group: "features",
  },
  {
    key: "node.routes.ha.probe_interval",
    since: "0.29",
    type: "duration",
    default: "10s",
    section: "devices",
    group: "failover",
    rare: true,
  },
  {
    key: "node.routes.ha.probe_timeout",
    since: "0.29",
    type: "duration",
    default: "5s",
    section: "devices",
    group: "failover",
    rare: true,
  },

  // --- System ------------------------------------------------------------
  {
    key: "check_updates",
    v29: "disable_check_updates",
    inverted29: true,
    type: "bool",
    default: true,
    section: "system",
    group: "general",
  },
  {
    key: "policy.mode",
    type: "select",
    default: "file",
    options: ["database", "file"],
    section: "system",
    group: "general",
    risk: "policyMode",
  },
  {
    key: "policy.path",
    type: "path",
    default: "",
    section: "system",
    group: "general",
  },
  {
    key: "log.level",
    type: "select",
    default: "info",
    options: ["error", "warn", "info", "debug", "trace"],
    section: "system",
    group: "log",
  },
  {
    key: "log.format",
    type: "select",
    default: "text",
    options: ["text", "json"],
    section: "system",
    group: "log",
  },
  {
    key: "database.type",
    type: "select",
    default: "sqlite",
    default29: "",
    options: ["sqlite", "postgres"],
    section: "system",
    group: "database",
    risk: "databaseType",
  },
  {
    key: "database.sqlite.path",
    type: "path",
    default: "/var/lib/headscale/db.sqlite",
    default29: "",
    section: "system",
    group: "database",
    risk: "sqlitePath",
  },
  {
    key: "database.postgres.host",
    type: "text",
    default: "",
    section: "system",
    group: "database",
  },
  {
    key: "database.postgres.port",
    type: "number",
    default: 0,
    section: "system",
    group: "database",
  },
  {
    key: "database.postgres.name",
    type: "text",
    default: "",
    section: "system",
    group: "database",
  },
  {
    key: "database.postgres.user",
    type: "text",
    default: "",
    section: "system",
    group: "database",
  },
  {
    key: "database.postgres.pass",
    type: "secret",
    default: "",
    section: "system",
    group: "database",
  },
  {
    key: "database.postgres.ssl",
    type: "text",
    default: "false",
    section: "system",
    group: "database",
  },
  {
    key: "database.postgres.max_open_conns",
    type: "number",
    default: 10,
    section: "system",
    group: "database",
    rare: true,
  },
  {
    key: "database.postgres.max_idle_conns",
    type: "number",
    default: 10,
    section: "system",
    group: "database",
    rare: true,
  },
  {
    key: "database.postgres.conn_max_idle_time_secs",
    type: "number",
    default: 3600,
    section: "system",
    group: "database",
    rare: true,
  },
  {
    key: "database.sqlite.write_ahead_log",
    type: "bool",
    default: true,
    section: "system",
    group: "database",
    rare: true,
  },
  {
    key: "database.sqlite.wal_autocheckpoint",
    type: "number",
    default: 1000,
    section: "system",
    group: "database",
    rare: true,
  },
  {
    key: "database.debug",
    type: "bool",
    default: false,
    section: "system",
    group: "database",
    rare: true,
  },
  {
    key: "database.gorm.slow_threshold",
    type: "number",
    default: 0,
    default29: 1000,
    section: "system",
    group: "database",
    rare: true,
  },
  {
    key: "database.gorm.parameterized_queries",
    type: "bool",
    default: false,
    default29: true,
    section: "system",
    group: "database",
    rare: true,
  },
  {
    key: "database.gorm.skip_err_record_not_found",
    type: "bool",
    default: false,
    default29: true,
    section: "system",
    group: "database",
    rare: true,
  },
  {
    key: "database.gorm.prepare_stmt",
    v29: "database.gorm.prepare_stmt",
    v30: null,
    type: "bool",
    default: true,
    section: "system",
    group: "database",
    rare: true,
  },
  {
    key: "noise.private_key_path",
    type: "path",
    default: "/var/lib/headscale/noise_private.key",
    default29: "",
    section: "system",
    group: "tuning",
    rare: true,
    risk: "noiseKey",
  },
  {
    key: "credentials.revoked_retention",
    v29: null,
    type: "duration",
    default: "168h",
    section: "system",
    group: "tuning",
    rare: true,
  },
  {
    key: "tailsql.enabled",
    v29: null,
    type: "bool",
    default: false,
    section: "system",
    group: "tuning",
    rare: true,
  },
  {
    key: "tailsql.state_dir",
    v29: null,
    type: "path",
    default: "/var/lib/headscale/tailsql",
    section: "system",
    group: "tuning",
    rare: true,
  },
  {
    key: "tuning.batch_change_delay",
    type: "duration",
    default: "800ms",
    section: "system",
    group: "tuning",
    rare: true,
  },
  {
    key: "tuning.batcher_workers",
    type: "number",
    default: 0,
    section: "system",
    group: "tuning",
    rare: true,
  },
  {
    key: "tuning.node_mapsession_buffered_chan_size",
    type: "number",
    default: 30,
    section: "system",
    group: "tuning",
    rare: true,
  },
  {
    key: "tuning.register_cache_expiration",
    type: "duration",
    default: "15m",
    section: "system",
    group: "tuning",
    rare: true,
  },
  {
    key: "tuning.register_cache_cleanup",
    until: "0.28",
    type: "duration",
    default: "20m",
    section: "system",
    group: "tuning",
    rare: true,
  },
  {
    key: "tuning.register_cache_max_entries",
    since: "0.29",
    type: "number",
    default: 1024,
    section: "system",
    group: "tuning",
    rare: true,
  },
  {
    key: "tuning.node_store_batch_size",
    since: "0.28",
    type: "number",
    default: 100,
    section: "system",
    group: "tuning",
    rare: true,
  },
  {
    key: "tuning.node_store_batch_timeout",
    since: "0.28",
    type: "duration",
    default: "500ms",
    section: "system",
    group: "tuning",
    rare: true,
  },
];

export const OPTION: Record<string, Option> = Object.fromEntries(
  OPTIONS.map((o) => [o.key, o]),
);

/** Path in the file, or null if the version does not know the setting. */
export function pathOf(option: Option, generation: Generation): string | null {
  if (option.since && !atLeast(generation, option.since)) return null;
  if (option.until && !atLeast(option.until, generation)) return null;
  if (option.v28 && !atLeast(generation, "0.29")) return option.v28;
  const special = generation === "0.30" ? option.v30 : option.v29;
  return special === undefined ? option.key : special;
}

export function defaultOf(option: Option, generation: Generation): unknown {
  return generation !== "0.30" && option.default29 !== undefined
    ? option.default29
    : option.default;
}

export const optionsFor = (generation: Generation, section?: SectionId) =>
  OPTIONS.filter(
    (o) =>
      pathOf(o, generation) !== null && (!section || o.section === section),
  );
