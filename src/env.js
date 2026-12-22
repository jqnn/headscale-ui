import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

export const env = createEnv({
  server: {
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    /** SQLite-Datei der Oberfläche, z. B. file:/data/ui.db */
    DATABASE_URL: z.string().min(1),
    /** Ablage für Schlüsseldatei und Einrichtungscode. */
    DATA_DIR: z.string().default("./data"),
    /** Öffentliche Adresse dieser Oberfläche. Nötig hinter einem Proxy für OIDC. */
    APP_URL: z.string().url().optional(),

    /** Adresse, unter der die Oberfläche Headscale erreicht. */
    HEADSCALE_URL: z.string().url().optional(),
    HEADSCALE_API_KEY: z.string().optional(),
    /** config.yaml aus Sicht dieser Oberfläche. */
    HEADSCALE_CONFIG_PATH: z.string().default("/etc/headscale/config.yaml"),
    /** config.yaml aus Sicht von Headscale, falls der Pfad dort anders ist. */
    HEADSCALE_CONFIG_PATH_IN_HEADSCALE: z.string().optional(),

    /** Wie Headscale neu gestartet wird. */
    HEADSCALE_CONTROL: z.enum(["docker", "command", "none"]).default("none"),
    HEADSCALE_CONTAINER: z.string().default("headscale"),
    DOCKER_SOCKET: z.string().default("/var/run/docker.sock"),
    HEADSCALE_RESTART_COMMAND: z.string().optional(),
    /** Gibt die letzten Zeilen des Protokolls aus, damit Startfehler erklärt werden. */
    HEADSCALE_LOG_COMMAND: z.string().optional(),
    /** Pfad zum headscale-Programm, um Änderungen vorab prüfen zu lassen. */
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
