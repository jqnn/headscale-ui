import type { Values } from "./document";

export type ConfigFiles = {
  /** null: PostgreSQL, which is no file. */
  database: string | null;
  /** The identity of the server. Without it, no device recognizes it. */
  key: string;
  others: string[];
};

/** From 0.30 on, secrets may be stored in a file of their own. */
const secretsIn = (value: unknown): string[] =>
  typeof value === "string"
    ? value.startsWith("file:")
      ? [value.slice("file:".length)]
      : []
    : typeof value === "object" && value !== null
      ? Object.values(value).flatMap(secretsIn)
      : [];

/** The files that config.yaml refers to and that belong to its state. */
export function filesIn(values: Values): ConfigFiles {
  const get = (key: string) => values[key]?.value;
  const path = (key: string) => {
    const value = get(key);
    return typeof value === "string" ? value : "";
  };
  const maps = get("derp.paths");
  const others = [
    get("derp.server.enabled") === true && path("derp.server.private_key_path"),
    // The value stays there after moving the rules into the database.
    get("policy.mode") === "file" && path("policy.path"),
    path("dns.extra_records_path"),
    path("oidc.client_secret_path"),
    ...(Array.isArray(maps) ? (maps as unknown[]).map(String) : []),
    ...Object.values(values).flatMap(({ value }) => secretsIn(value)),
  ];
  return {
    database:
      get("database.type") === "postgres" ? null : path("database.sqlite.path"),
    key: path("noise.private_key_path"),
    others: [...new Set(others.filter((entry) => entry !== false))].filter(
      Boolean,
    ),
  };
}
