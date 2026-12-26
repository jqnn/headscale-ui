import "server-only";

import { execFile } from "node:child_process";
import { constants } from "node:fs";
import { access, readFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative } from "node:path";

import { getI18n } from "~/i18n/server";
import { Explained } from "~/server/explained";
import type { Generation } from "~/lib/headscale-types";
import { env } from "~/env";
import { docker } from "./docker";
import { localFiles, preferring, type Files } from "./files";
import { findHeadscale, socketIn } from "./kubernetes";

export type RunResult = { code: number; output: string };

/** How the interface accesses the running Headscale service. */
export interface Controller {
  kind: "docker" | "kubernetes" | "command" | "none";
  canRestart: boolean;
  /** `work` takes place in between, while Headscale is not running. */
  restart(work?: () => Promise<void>): Promise<void>;
  /** Whether it really is not running then. Otherwise it is just before. */
  canStop: boolean;
  files: Files;
  /** Runs the headscale binary, or null if that is not possible. */
  run: ((args: string[]) => Promise<RunResult>) | null;
  /** The last lines of the log, or null if nothing says how to read it. */
  logs: ((lines?: number) => Promise<string>) | null;
  /** How long the restart may take. */
  patienceMs: number;
}

/** Stay below 60 seconds, otherwise a proxy in front gives up. */
const PATIENCE = 25_000;

const exec = (
  file: string,
  args: string[],
  { timeout = 60_000, env }: { timeout?: number; env?: NodeJS.ProcessEnv } = {},
) =>
  new Promise<RunResult>((resolve) => {
    execFile(
      file,
      args,
      { timeout, env, maxBuffer: 4 * 1024 * 1024 },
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
      restart: (work) => container.restart(work),
      canStop: true,
      // The folder of config.yaml is often read-only in the container.
      files: preferring(localFiles(besideConfig), container.files),
      run: runLocal ?? ((args) => container.exec(["headscale", ...args])),
      logs: (lines) => container.logs(lines),
      patienceMs: PATIENCE,
    };
  }
  if (env.HEADSCALE_CONTROL === "kubernetes")
    return {
      kind: "kubernetes",
      canRestart: true,
      canStop: false,
      files: preferring(
        localFiles(localPath),
        localFiles(async (path) => {
          const pid = await findHeadscale();
          return pid === null ? null : `/proc/${pid}/root${absolute(path)}`;
        }),
      ),
      restart: async (work) => {
        await work?.();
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
      canStop: false,
      files: localFiles(localPath),
      restart: async (work) => {
        await work?.();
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
            (
              await exec("/bin/sh", ["-c", env.HEADSCALE_LOG_COMMAND!], {
                timeout: 10_000,
              })
            ).output
        : null,
      patienceMs: PATIENCE,
    };
  }
  return {
    kind: "none",
    canRestart: false,
    canStop: false,
    files: localFiles(localPath),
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
  if (pid === null || !(await access(file, constants.X_OK).then(yes, no)))
    return { code: 127, output: "" };
  const config = await readFile(env.HEADSCALE_CONFIG_PATH, "utf8").catch(
    () => "",
  );
  // Otherwise it would look for the running Headscale in this container.
  const HEADSCALE_UNIX_SOCKET = `/proc/${pid}/root${absolute(socketIn(config))}`;
  return exec(file, args, { env: { ...process.env, HEADSCALE_UNIX_SOCKET } });
}
const yes = () => true;
const no = () => false;

/** Path of config.yaml as Headscale sees it. */
export const headscaleConfigPath = () =>
  env.HEADSCALE_CONFIG_PATH_IN_HEADSCALE ?? env.HEADSCALE_CONFIG_PATH;

/** Relative paths in config.yaml start in its folder. */
export const absolute = (path: string) =>
  isAbsolute(path) ? path : join(dirname(headscaleConfigPath()), path);

/**
 * Where this interface sees a file from the folder of config.yaml. null: the
 * file is somewhere else.
 */
function besideConfig(path: string): string | null {
  const inside = relative(dirname(headscaleConfigPath()), absolute(path));
  return inside.startsWith("..") || isAbsolute(inside)
    ? null
    : join(dirname(env.HEADSCALE_CONFIG_PATH), inside);
}

/** Translates a path as seen by Headscale into the interface's view. */
export const localPath = (path: string) => besideConfig(path) ?? absolute(path);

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
  const lines = text.split("\n");
  const errors = lines.filter((line) =>
    /\b(ERR|FTL|PNC|FATAL|panic|error)\b/i.test(line),
  );
  // Every new attempt to start fails in the same way.
  const last = new Map(
    (errors.length ? errors : lines).map((line) => [
      line.replace(/^\d{4}-\d\d-\d\dT\S+ /, ""),
      line,
    ]),
  );
  return [...last.values()].slice(-4).join("\n");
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
