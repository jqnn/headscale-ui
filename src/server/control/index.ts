import "server-only";

import { execFile } from "node:child_process";

import { getI18n } from "~/i18n/server";
import type { Generation } from "~/lib/headscale-types";
import { env } from "~/env";
import { docker } from "./docker";

export type RunResult = { code: number; output: string };

/** Wie die Oberfläche auf den laufenden Headscale-Dienst zugreift. */
export interface Controller {
  kind: "docker" | "command" | "none";
  canRestart: boolean;
  restart(): Promise<void>;
  /** Führt das headscale-Programm aus, oder null, wenn das nicht geht. */
  run: ((args: string[]) => Promise<RunResult>) | null;
  logs: (() => Promise<string>) | null;
}

const exec = (file: string, args: string[], timeout = 60_000) =>
  new Promise<RunResult>((resolve) => {
    execFile(
      file,
      args,
      { timeout, maxBuffer: 4 * 1024 * 1024 },
      (error, stdout, stderr) =>
        resolve({
          code: error ? (typeof error.code === "number" ? error.code : 1) : 0,
          output: stdout + stderr + (error && !stderr ? error.message : ""),
        }),
    );
  });

export function controller(): Controller {
  const runLocal = env.HEADSCALE_BINARY
    ? (args: string[]) => exec(env.HEADSCALE_BINARY!, args)
    : null;

  if (env.HEADSCALE_CONTROL === "docker") {
    const container = docker(env.DOCKER_SOCKET, env.HEADSCALE_CONTAINER);
    return {
      kind: "docker",
      canRestart: true,
      restart: () => container.restart(),
      run: runLocal ?? ((args) => container.exec(["headscale", ...args])),
      logs: () => container.logs(),
    };
  }
  if (env.HEADSCALE_CONTROL === "command" && env.HEADSCALE_RESTART_COMMAND) {
    // Der Befehl kommt nur aus der Umgebung, nie aus der Oberfläche.
    const command = env.HEADSCALE_RESTART_COMMAND;
    return {
      kind: "command",
      canRestart: true,
      restart: async () => {
        const { code, output } = await exec("/bin/sh", ["-c", command]);
        if (code !== 0)
          throw new Error(
            (await getI18n()).t("errors.restartFailed", {
              output: output.trim().slice(0, 500),
            }),
          );
      },
      run: runLocal,
      logs: env.HEADSCALE_LOG_COMMAND
        ? async () =>
            (await exec("/bin/sh", ["-c", env.HEADSCALE_LOG_COMMAND!], 10_000))
              .output
        : null,
    };
  }
  return {
    kind: "none",
    canRestart: false,
    restart: async () => {
      throw new Error((await getI18n()).t("errors.noRestart"));
    },
    run: runLocal,
    logs: null,
  };
}

/** Pfad der config.yaml, wie Headscale ihn sieht. */
export const headscaleConfigPath = () =>
  env.HEADSCALE_CONFIG_PATH_IN_HEADSCALE ?? env.HEADSCALE_CONFIG_PATH;

const ANSI = /\u001b\[[0-9;]*m/g;

/** Zieht aus der Ausgabe von Headscale den Satz, der den Fehler erklärt. */
export function explain(output: string): string {
  const text = output.replace(ANSI, "").replaceAll("\r", "").trim();
  const at = [...text.matchAll(/^Error: /gm)].at(-1)?.index;
  if (at !== undefined) {
    const lines = text.slice(at + 7).split("\n");
    // Danach folgt im Protokoll oft schon der nächste Startversuch.
    const end = lines.findIndex((line) =>
      /^(\d{4}-\d\d-\d\dT|\{"level"|\[)/.test(line),
    );
    return lines
      .slice(0, end < 0 ? 12 : end)
      .filter((line) => line.trim())
      .map((line) =>
        line.replace(
          /^((configuration error|loading configuration|loading config file [^:]+|Fatal config error|creating new headscale|headscale ran into an error and had to shut down): )+/,
          "",
        ),
      )
      .join("\n");
  }
  const errors = text
    .split("\n")
    .filter((line) => /\b(ERR|FTL|PNC|FATAL|panic|error)\b/i.test(line));
  return (errors.length ? errors : text.split("\n")).slice(-4).join("\n");
}

/** Lässt Headscale selbst eine Datei prüfen. null: ging nicht, sonst Ergebnis. */
export const checkConfigFile = (path: string, generation: Generation) =>
  check(
    generation === "0.29"
      ? ["-c", path, "configtest"]
      : ["check", "config", path],
  );

/** Version des installierten Headscale, auch wenn es gerade nicht läuft. */
export async function installedVersions(): Promise<string[]> {
  const { logs, run } = controller();
  const [log, result] = await Promise.all([
    logs?.().catch(() => ""),
    run?.(["version"]).catch(() => null),
  ]);
  return [
    log ? versionInLog(log) : null,
    result ? /\bv?\d+\.\d+\.\d+\S*/.exec(result.output)?.[0] : null,
  ].filter((version) => version != null);
}

/** Beim Start nennt Headscale seine Version, oder es lehnt die Datei ab. */
export function versionInLog(log: string): string | null {
  const last = [
    ...log
      .replace(ANSI, "")
      .matchAll(
        /starting headscale\b.*\bversion=(v?\d+\.\d+\S*)|\b(?:configuration key \S+ was removed in|unknown configuration key) /g,
      ),
  ].at(-1);
  // Diese Meldungen gibt es erst ab 0.30, auch wenn sie ältere Versionen nennen.
  return last ? (last[1] ?? "0.30") : null;
}

/** Prüft die Datei mit eigenen DNS-Namen. Den Befehl gibt es erst ab 0.30. */
export const checkRecordsFile = (path: string) =>
  check(["check", "extra-records", path]);

async function check(
  args: string[],
): Promise<{ ok: boolean; message: string } | null> {
  const { run } = controller();
  if (!run) return null;
  try {
    const { code, output } = await run(args);
    // 126/127: Programm nicht ausführbar oder nicht gefunden.
    if (code === 126 || code === 127) return null;
    return { ok: code === 0, message: code === 0 ? "" : explain(output) };
  } catch {
    return null;
  }
}

/** Erstellt einen API-Schlüssel über das headscale-Programm. */
export async function createApiKeyLocally(
  generation: Generation,
): Promise<string | null> {
  const { run } = controller();
  if (!run) return null;
  const config = ["-c", headscaleConfigPath()];
  try {
    const { code, output } = await run([
      ...config,
      ...(generation === "0.29"
        ? ["apikeys", "create", "-e", "365d", "-o", "json"]
        : ["api", "keys", "create", "-e", "365d", "-o", "json"]),
    ]);
    if (code !== 0) return null;
    return (
      /hskey-api-[A-Za-z0-9_-]+/.exec(output.replace(ANSI, ""))?.[0] ?? null
    );
  } catch {
    return null;
  }
}
