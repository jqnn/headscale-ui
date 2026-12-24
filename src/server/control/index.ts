import "server-only";

import { execFile } from "node:child_process";
import { constants } from "node:fs";
import { access } from "node:fs/promises";

import { getI18n } from "~/i18n/server";
import { Explained } from "~/server/explained";
import type { Generation } from "~/lib/headscale-types";
import { env } from "~/env";
import { docker } from "./docker";
import { findHeadscale } from "./kubernetes";

export type RunResult = { code: number; output: string };

/** How the interface accesses the running Headscale service. */
export interface Controller {
  kind: "docker" | "kubernetes" | "command" | "none";
  canRestart: boolean;
  restart(): Promise<void>;
  /** Runs the headscale binary, or null if that is not possible. */
  run: ((args: string[]) => Promise<RunResult>) | null;
  logs: (() => Promise<string>) | null;
  /** How long the restart may take. */
  patienceMs: number;
}

/** Stay below 60 seconds, otherwise a proxy in front gives up. */
const PATIENCE = 25_000;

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
    const container = docker(
      env.DOCKER_SOCKET,
      env.HEADSCALE_CONTAINER_LABEL
        ? { label: env.HEADSCALE_CONTAINER_LABEL }
        : { name: env.HEADSCALE_CONTAINER },
    );
    return {
      kind: "docker",
      canRestart: true,
      restart: () => container.restart(),
      run: runLocal ?? ((args) => container.exec(["headscale", ...args])),
      logs: () => container.logs(),
      patienceMs: PATIENCE,
    };
  }
  if (env.HEADSCALE_CONTROL === "kubernetes")
    return {
      kind: "kubernetes",
      canRestart: true,
      restart: async () => {
        const pid = await findHeadscale();
        if (pid === null)
          throw new Explained((await getI18n()).t("errors.noProcess"));
        process.kill(pid, "SIGTERM");
      },
      run: runLocal ?? runFromProcess,
      logs: null,
      // After several restarts Kubernetes waits before the next one.
      patienceMs: 2 * PATIENCE,
    };
  if (env.HEADSCALE_CONTROL === "command" && env.HEADSCALE_RESTART_COMMAND) {
    // The command only comes from the environment, never from the interface.
    const command = env.HEADSCALE_RESTART_COMMAND;
    return {
      kind: "command",
      canRestart: true,
      restart: async () => {
        const { code, output } = await exec("/bin/sh", ["-c", command]);
        if (code !== 0)
          throw new Explained(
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
      patienceMs: PATIENCE,
    };
  }
  return {
    kind: "none",
    canRestart: false,
    restart: async () => {
      throw new Explained((await getI18n()).t("errors.noRestart"));
    },
    run: runLocal,
    logs: null,
    patienceMs: PATIENCE,
  };
}

/** The program is in the other container, but can be run through /proc. */
async function runFromProcess(args: string[]): Promise<RunResult> {
  const pid = await findHeadscale();
  const file = `/proc/${pid}/exe`;
  return pid !== null && (await access(file, constants.X_OK).then(yes, no))
    ? exec(file, args)
    : { code: 127, output: "" };
}
const yes = () => true;
const no = () => false;

/** Path of config.yaml as Headscale sees it. */
export const headscaleConfigPath = () =>
  env.HEADSCALE_CONFIG_PATH_IN_HEADSCALE ?? env.HEADSCALE_CONFIG_PATH;

const ANSI = /\u001b\[[0-9;]*m/g;

/** Extracts the sentence that explains the error from Headscale's output. */
export function explain(output: string): string {
  const text = output.replace(ANSI, "").replaceAll("\r", "").trim();
  const at = [...text.matchAll(/^Error: /gm)].at(-1)?.index;
  if (at !== undefined) {
    const lines = text.slice(at + 7).split("\n");
    // After that, the log often already contains the next start attempt.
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

/**
 * Has Headscale itself check a file. null: not possible, otherwise the result.
 */
export const checkConfigFile = (path: string, generation: Generation) =>
  check(
    generation === "0.30"
      ? ["check", "config", path]
      : ["-c", path, "configtest"],
  );

/** Version of the installed Headscale, even if it is not running right now. */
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

/** On startup Headscale states its version, or it rejects the file. */
export function versionInLog(log: string): string | null {
  const last = [
    ...log
      .replace(ANSI, "")
      .matchAll(
        /starting headscale\b.*\bversion=(v?\d+\.\d+\S*)|\b(?:configuration key \S+ was removed in|unknown configuration key) /g,
      ),
  ].at(-1);
  // These messages only exist from 0.30 on, even if they mention older
  // versions.
  return last ? (last[1] ?? "0.30") : null;
}

/**
 * Checks the file with custom DNS names. The command only exists from 0.30 on.
 */
export const checkRecordsFile = (path: string) =>
  check(["check", "extra-records", path]);

async function check(
  args: string[],
): Promise<{ ok: boolean; message: string } | null> {
  const { run } = controller();
  if (!run) return null;
  try {
    const { code, output } = await run(args);
    // 126/127: program not executable or not found.
    if (code === 126 || code === 127) return null;
    return { ok: code === 0, message: code === 0 ? "" : explain(output) };
  } catch {
    return null;
  }
}

/** Up to 0.27 keys have no prefix marker, they are "prefix.secret". */
export const apiKeyIn = (output: string): string | null =>
  /hskey-api-[A-Za-z0-9_-]+|(?<![A-Za-z0-9_-])[A-Za-z0-9_-]{7}\.[A-Za-z0-9_-]{32,}/.exec(
    output.replace(ANSI, ""),
  )?.[0] ?? null;

/** Creates an API key through the headscale binary. */
export async function createApiKeyLocally(
  generation: Generation,
): Promise<string | null> {
  const { run } = controller();
  if (!run) return null;
  const config = ["-c", headscaleConfigPath()];
  try {
    const { code, output } = await run([
      ...config,
      ...(generation === "0.30"
        ? ["api", "keys", "create", "-e", "365d", "-o", "json"]
        : ["apikeys", "create", "-e", "365d", "-o", "json"]),
    ]);
    if (code !== 0) return null;
    return apiKeyIn(output);
  } catch {
    return null;
  }
}
