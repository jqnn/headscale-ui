import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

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

    /** Address at which the interface reaches Headscale. */
    HEADSCALE_URL: z.string().url().optional(),
    HEADSCALE_API_KEY: z.string().optional(),
    /** config.yaml as seen by this interface. */
    HEADSCALE_CONFIG_PATH: z.string().default("/etc/headscale/config.yaml"),
    /** config.yaml as seen by Headscale, if the path differs there. */
    HEADSCALE_CONFIG_PATH_IN_HEADSCALE: z.string().optional(),

    /** How Headscale is restarted. */
    HEADSCALE_CONTROL: z.enum(["docker", "command", "none"]).default("none"),
    HEADSCALE_CONTAINER: z.string().default("headscale"),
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
    HEADSCALE_API_KEY: process.env.HEADSCALE_API_KEY,
    HEADSCALE_CONFIG_PATH: process.env.HEADSCALE_CONFIG_PATH,
    HEADSCALE_CONFIG_PATH_IN_HEADSCALE:
      process.env.HEADSCALE_CONFIG_PATH_IN_HEADSCALE,
    HEADSCALE_CONTROL: process.env.HEADSCALE_CONTROL,
    HEADSCALE_CONTAINER: process.env.HEADSCALE_CONTAINER,
    DOCKER_SOCKET: process.env.DOCKER_SOCKET,
    HEADSCALE_RESTART_COMMAND: process.env.HEADSCALE_RESTART_COMMAND,
    HEADSCALE_LOG_COMMAND: process.env.HEADSCALE_LOG_COMMAND,
    HEADSCALE_BINARY: process.env.HEADSCALE_BINARY,
  },
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
  emptyStringAsUndefined: true,
});
