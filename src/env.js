import { readFileSync } from "node:fs";
import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

/**
 * Secrets may also be stored in a file, such as a Docker secret:
 * NAME_FILE then contains its path.
 * @param {string} name
 */
const secret = (name) => {
  const file = process.env[`${name}_FILE`];
  return process.env[name]
    ? process.env[name]
    : file && !process.env.SKIP_ENV_VALIDATION
      ? readFileSync(file, "utf8").trim()
      : undefined;
};

const role = z.enum(["admin", "network", "it", "auditor", "viewer", "member"]);
/** Comma-separated list. */
const list = z
  .string()
  .transform((text) => text.split(/[\s,]+/).filter(Boolean));

export const env = createEnv({
  server: {
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    /** SQLite file of the interface, e.g. file:/data/ui.db */
    DATABASE_URL: z.string().min(1),
    /** Location of the key file and the setup code. */
    DATA_DIR: z.string().default("./data"),
    /** Public address of this interface. Needed behind a proxy for OIDC. */
    APP_URL: z.string().url().optional(),
    /** Base path, e.g. /admin. Without our image it must be set at build time. */
    BASE_PATH: z
      .string()
      .regex(/^(\/[A-Za-z0-9._~-]+)+$/, "must look like /admin")
      .optional(),
    /** Turns on /api/info and protects it. */
    INFO_SECRET: z.string().min(16).optional(),
    LOG_FORMAT: z.enum(["text", "json"]).default("text"),

    /**
     * Sign-in by a proxy in front: the header with the username and the
     * addresses that are trusted to send it.
     */
    PROXY_AUTH_HEADER: z.string().optional(),
    PROXY_AUTH_TRUSTED: list.default(["127.0.0.1/32", "::1/128"]),
    PROXY_AUTH_EMAIL_HEADER: z.string().optional(),
    PROXY_AUTH_NAME_HEADER: z.string().optional(),
    PROXY_AUTH_PICTURE_HEADER: z.string().optional(),
    PROXY_AUTH_ROLE_HEADER: z.string().optional(),
    PROXY_AUTH_GROUPS_HEADER: z.string().optional(),

    /** Sign-in with a signed JWT in a header. */
    JWT_AUTH_HEADER: z.string().optional(),
    JWT_AUTH_ISSUER: z.string().optional(),
    JWT_AUTH_AUDIENCE: list.optional(),
    JWT_AUTH_JWKS_URL: z
      .string()
      .regex(
        /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1|\[::1\])[:/])/,
        "must use https",
      )
      .optional(),
    JWT_AUTH_ROLE_CLAIM: z.string().optional(),
    JWT_AUTH_GROUPS_CLAIM: z.string().optional(),

    /** Role for accounts newly created by proxy or JWT. */
    AUTH_DEFAULT_ROLE: role.default("member"),
    /** Where "Sign out" leads if a proxy or JWT signed the person in. */
    AUTH_LOGOUT_URL: z.string().url().optional(),

    /** Address at which the interface reaches Headscale. */
    HEADSCALE_URL: z.string().url().optional(),
    HEADSCALE_API_KEY: z.string().optional(),
    /** Address for the devices, if it does not come from config.yaml. */
    HEADSCALE_PUBLIC_URL: z.string().url().optional(),
    /** config.yaml as seen by this interface. */
    HEADSCALE_CONFIG_PATH: z.string().default("/etc/headscale/config.yaml"),
    /** config.yaml as seen by Headscale, if the path differs there. */
    HEADSCALE_CONFIG_PATH_IN_HEADSCALE: z.string().optional(),
    /** File with custom DNS names, as seen from this interface. */
    HEADSCALE_DNS_RECORDS_PATH: z.string().optional(),

    /** How Headscale is restarted. */
    HEADSCALE_CONTROL: z
      .enum(["docker", "kubernetes", "command", "none"])
      .default("none"),
    HEADSCALE_CONTAINER: z.string().default("headscale"),
    /** Find the container by a label instead of its name: name or name=value. */
    HEADSCALE_CONTAINER_LABEL: z.string().optional(),
    /** Path, unix://, tcp://, http:// or https:// */
    DOCKER_SOCKET: z.string().default("/var/run/docker.sock"),
    HEADSCALE_RESTART_COMMAND: z.string().optional(),
    /**
     * Prints the last lines of the log, so that startup errors can be
     * explained.
     */
    HEADSCALE_LOG_COMMAND: z.string().optional(),
    /** Path to the headscale binary, to have changes validated in advance. */
    HEADSCALE_BINARY: z.string().optional(),
  },
  client: {},
  runtimeEnv: {
    NODE_ENV: process.env.NODE_ENV,
    DATABASE_URL: process.env.DATABASE_URL,
    DATA_DIR: process.env.DATA_DIR,
    APP_URL: process.env.APP_URL,
    HEADSCALE_URL: process.env.HEADSCALE_URL,
    BASE_PATH: process.env.BASE_PATH,
    INFO_SECRET: secret("INFO_SECRET"),
    LOG_FORMAT: process.env.LOG_FORMAT,
    PROXY_AUTH_HEADER: process.env.PROXY_AUTH_HEADER,
    PROXY_AUTH_TRUSTED: process.env.PROXY_AUTH_TRUSTED,
    PROXY_AUTH_EMAIL_HEADER: process.env.PROXY_AUTH_EMAIL_HEADER,
    PROXY_AUTH_NAME_HEADER: process.env.PROXY_AUTH_NAME_HEADER,
    PROXY_AUTH_PICTURE_HEADER: process.env.PROXY_AUTH_PICTURE_HEADER,
    PROXY_AUTH_ROLE_HEADER: process.env.PROXY_AUTH_ROLE_HEADER,
    PROXY_AUTH_GROUPS_HEADER: process.env.PROXY_AUTH_GROUPS_HEADER,
    JWT_AUTH_HEADER: process.env.JWT_AUTH_HEADER,
    JWT_AUTH_ISSUER: process.env.JWT_AUTH_ISSUER,
    JWT_AUTH_AUDIENCE: process.env.JWT_AUTH_AUDIENCE,
    JWT_AUTH_JWKS_URL: process.env.JWT_AUTH_JWKS_URL,
    JWT_AUTH_ROLE_CLAIM: process.env.JWT_AUTH_ROLE_CLAIM,
    JWT_AUTH_GROUPS_CLAIM: process.env.JWT_AUTH_GROUPS_CLAIM,
    AUTH_DEFAULT_ROLE: process.env.AUTH_DEFAULT_ROLE,
    AUTH_LOGOUT_URL: process.env.AUTH_LOGOUT_URL,
    HEADSCALE_API_KEY: secret("HEADSCALE_API_KEY"),
    HEADSCALE_PUBLIC_URL: process.env.HEADSCALE_PUBLIC_URL,
    HEADSCALE_CONFIG_PATH: process.env.HEADSCALE_CONFIG_PATH,
    HEADSCALE_CONFIG_PATH_IN_HEADSCALE:
      process.env.HEADSCALE_CONFIG_PATH_IN_HEADSCALE,
    HEADSCALE_DNS_RECORDS_PATH: process.env.HEADSCALE_DNS_RECORDS_PATH,
    HEADSCALE_CONTAINER_LABEL: process.env.HEADSCALE_CONTAINER_LABEL,
    HEADSCALE_CONTROL: process.env.HEADSCALE_CONTROL,
    HEADSCALE_CONTAINER: process.env.HEADSCALE_CONTAINER,
    DOCKER_SOCKET: process.env.DOCKER_SOCKET,
    HEADSCALE_RESTART_COMMAND: process.env.HEADSCALE_RESTART_COMMAND,
    HEADSCALE_LOG_COMMAND: process.env.HEADSCALE_LOG_COMMAND,
    HEADSCALE_BINARY: process.env.HEADSCALE_BINARY,
  },
  createFinalSchema: (shape) =>
    z.object(shape).superRefine((env, ctx) => {
      /** @param {string} message */
      const fail = (message) => ctx.addIssue({ code: "custom", message });
      if (
        env.JWT_AUTH_HEADER &&
        !(env.JWT_AUTH_ISSUER && env.JWT_AUTH_AUDIENCE && env.JWT_AUTH_JWKS_URL)
      )
        fail(
          "JWT_AUTH_HEADER also needs JWT_AUTH_ISSUER, JWT_AUTH_AUDIENCE and JWT_AUTH_JWKS_URL",
        );
      if (env.JWT_AUTH_HEADER && env.PROXY_AUTH_HEADER)
        fail("Use either PROXY_AUTH_HEADER or JWT_AUTH_HEADER, not both");
    }),
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
  emptyStringAsUndefined: true,
});
