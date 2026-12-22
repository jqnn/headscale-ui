import "server-only";

import { env } from "~/env";

type Level = "info" | "warn" | "error";
type Fields = Record<string, unknown>;

const reason = (value: unknown) =>
  value instanceof Error
    ? env.LOG_FORMAT === "json"
      ? (value.stack ?? value.message)
      : value.message
    : value;

/** One line per event, as text or, with LOG_FORMAT=json, as JSON. */
function write(level: Level, component: string, message: string, more: Fields) {
  const fields = Object.fromEntries(
    Object.entries(more)
      .filter(([, value]) => value !== undefined)
      .map(([key, value]) => [key, reason(value)]),
  );
  const time = new Date().toISOString();
  const line =
    env.LOG_FORMAT === "json"
      ? JSON.stringify({ time, level, component, message, ...fields })
      : [
          `${time} ${level.toUpperCase()} ${component}: ${message}`,
          ...Object.entries(fields).map(
            ([key, value]) =>
              `${key}=${typeof value === "string" && !/[\s"]/.test(value) ? value : JSON.stringify(value)}`,
          ),
        ].join(" ");
  // Not via console: server/start.mjs intercepts that for foreign messages.
  (level === "info" ? process.stdout : process.stderr).write(line + "\n");
}

export const log = {
  info: (component: string, message: string, fields: Fields = {}) =>
    write("info", component, message, fields),
  warn: (component: string, message: string, fields: Fields = {}) =>
    write("warn", component, message, fields),
  error: (component: string, message: string, fields: Fields = {}) =>
    write("error", component, message, fields),
};
