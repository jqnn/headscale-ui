const LEVELS = ["trace", "debug", "info", "warn", "error"] as const;
export type LogLevel = (typeof LEVELS)[number];
export type LogLine = {
  /** Empty for lines that Headscale writes without one. */
  time: string | null;
  level: LogLevel | null;
  text: string;
};

const ANSI = /\u001b\[[0-9;]*m/g;
/** The short names in the text format. A fatal error is the worst of errors. */
const SHORT: Record<string, LogLevel> = {
  TRC: "trace",
  DBG: "debug",
  INF: "info",
  WRN: "warn",
  ERR: "error",
  FTL: "error",
  PNC: "error",
};
const TEXT =
  /^(\d{4}-\d\d-\d\dT[\d:.]+(?:Z|[+-]\d\d:\d\d)) (TRC|DBG|INF|WRN|ERR|FTL|PNC)(?: (.*))?$/;

const levelOf = (name: unknown): LogLevel | null =>
  LEVELS.find((level) => level === name) ??
  (name === "fatal" || name === "panic" ? "error" : null);

function fromJson(line: string): LogLine | null {
  if (!line.startsWith("{")) return null;
  try {
    const { level, time, message, ...fields } = JSON.parse(line) as Record<
      string,
      unknown
    >;
    const known = levelOf(level);
    if (!known) return null;
    const at =
      typeof time === "number"
        ? // Seconds or, in more detail, milliseconds since 1970.
          new Date(time < 1e12 ? time * 1000 : time).toISOString()
        : typeof time === "string"
          ? time
          : null;
    const more = Object.entries(fields).map(
      ([key, value]) =>
        `${key}=${typeof value === "string" ? value : JSON.stringify(value)}`,
    );
    return {
      time: at,
      level: known,
      text: [typeof message === "string" ? message : "", ...more]
        .filter(Boolean)
        .join(" "),
    };
  } catch {
    return null;
  }
}

/**
 * Reads what Headscale writes, as text or as JSON. Lines without a start of
 * their own continue the message above, for example the reasons for a crash.
 */
export function parseLog(output: string): LogLine[] {
  const lines: LogLine[] = [];
  for (const raw of output.replace(ANSI, "").split(/\r*\n/)) {
    if (!raw.trim()) continue;
    const text = TEXT.exec(raw);
    const line = text
      ? { time: text[1]!, level: SHORT[text[2]!]!, text: text[3] ?? "" }
      : fromJson(raw);
    const last = lines.at(-1);
    if (line) lines.push(line);
    else if (last?.level)
      last.text = last.text ? `${last.text}\n${raw}` : raw.trim();
    else lines.push({ time: null, level: null, text: raw });
  }
  return lines;
}

export const isProblem = ({ level }: LogLine) =>
  level === "warn" || level === "error";

const REQUEST =
  /^http request (?=.*\bmethod=(\S+))(?=.*\bpath=(\S+)).*\bstatus=[12]/;
const OF_DEVICES =
  /^\/(?:machine|ts2021|key|derp|bootstrap-dns|generate_204)(?:[/?]|$)/;
const OF_THIS_INTERFACE = /^\/(?:api|health|version)(?:[/?]|$)/;

/**
 * A request that went well and says nothing: devices and this interface make
 * them all the time, and little else would be left to see.
 */
export function isRoutine({ text }: LogLine) {
  const [, method, path] = REQUEST.exec(text) ?? [];
  if (!method || !path) return false;
  return (
    OF_DEVICES.test(path) || (method === "GET" && OF_THIS_INTERFACE.test(path))
  );
}
