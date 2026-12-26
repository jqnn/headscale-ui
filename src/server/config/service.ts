import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { access, chown, readFile, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join } from "node:path";
import { parseDocument } from "yaml";

import type { I18n } from "~/i18n";
import { exclusive, working } from "./progress";
import { Explained } from "~/server/explained";
import { getI18n } from "~/i18n/server";
import { writeSummary } from "~/lib/audit-text";
import { atLeast, type Generation } from "~/lib/headscale-types";
import { env } from "~/env";
import { OPTION, type Option } from "~/lib/config/catalog";
import {
  applyChanges,
  blockingProblems,
  checkRecord,
  ConfigError,
  readValues,
  redact,
  restoreSecrets,
  unknownKeys,
  validate,
  type Changes,
  type ConfigProblem,
  type Values,
} from "~/lib/config/document";
import { patchOf } from "~/lib/diff";
import { newRecords, parseRecords, type DnsRecord } from "~/lib/config/records";
import { needsUpgrade, upgrade } from "~/lib/config/upgrade";
import { audit } from "~/server/audit";
import { backupAccess, takeBackup } from "~/server/backup/take";
import { explainPolicyError } from "~/lib/policy/errors";
import {
  checkConfigFile,
  checkRecordsFile,
  controller,
  explain,
  headscaleConfigPath,
  installedVersions,
  localPath,
} from "~/server/control";
import { db } from "~/server/db";
import {
  fetchVersion,
  forgetConnection,
  generationOf,
} from "~/server/headscale";
import { http } from "~/server/headscale/http";
import { decrypt, encrypt } from "~/server/secrets";
import { getConnection, getSetting, setSetting } from "~/server/settings";

export type Edit =
  | { kind: "changes"; changes: Changes }
  /** Entire file from the text view, secrets masked. */
  | { kind: "text"; text: string };

const hash = (text: string) =>
  createHash("sha256").update(text).digest("hex").slice(0, 16);

export type ConfigAccess =
  { state: "ok" } | { state: "readonly" } | { state: "missing"; path: string };

export async function configAccess(): Promise<ConfigAccess> {
  const path = env.HEADSCALE_CONFIG_PATH;
  try {
    await access(path, constants.R_OK);
  } catch {
    return { state: "missing", path };
  }
  try {
    await access(path, constants.W_OK);
    return { state: "ok" };
  } catch {
    return { state: "readonly" };
  }
}

const readConfig = () => readFile(env.HEADSCALE_CONFIG_PATH, "utf8");

/**
 * Remembers the last version seen. If Headscale is not running, the
 * configuration must still be readable and repairable. Right after the update
 * to 0.30 it does not start with the old file; the binary or its log then
 * reveals the new version.
 */
async function detectGeneration(): Promise<{
  generation: Generation;
  /** Headscale is not running, and nothing reveals which version it is. */
  unsure: boolean;
}> {
  const known = (await getSetting("headscale.generation")) ?? "0.29";
  const connection = await getConnection();
  if (!connection) return { generation: known, unsure: false };
  try {
    const now = generationOf(await fetchVersion(connection.url));
    if (now !== known) await setSetting("headscale.generation", now);
    return { generation: now, unsure: false };
  } catch {
    // There is no way back, because newer versions rebuild the database.
    if (known === "0.30") return { generation: known, unsure: false };
    const seen = (await installedVersions()).map(generationOf);
    return {
      generation: seen.reduce((a, b) => (atLeast(b, a) ? b : a), known),
      unsure: seen.length === 0,
    };
  }
}

export const currentGeneration = async () =>
  (await detectGeneration()).generation;

const outdated = (text: string, generation: Generation) =>
  needsUpgrade(text, generation);

/**
 * The state the interface works with. The file of an older version is treated
 * as already converted; applying changes then writes it that way, too.
 */
const modern = (text: string, generation: Generation) =>
  outdated(text, generation) ? upgrade(text, generation).text : text;

function analyze(raw: string, generation: Generation, i18n: I18n) {
  const text = modern(raw, generation);
  const readable = !parseDocument(text).errors.length;
  return {
    hash: hash(raw),
    outdated: outdated(raw, generation),
    legacy: needsUpgrade(raw),
    text: readable ? redact(text) : "",
    values: readable ? readValues(text, generation) : {},
    unknown: readable
      ? unknownKeys(text, generation).filter((k) => !k.startsWith("cli"))
      : [],
    problems: validate(text, generation, i18n),
  };
}

const analyzed = new Map<
  string,
  { raw: string; result: ReturnType<typeof analyze> }
>();

/**
 * Every open page polls the state every few seconds, but the file hardly ever
 * changes. It is therefore only analyzed when its content is new.
 */
function analysis(raw: string, generation: Generation, i18n: I18n) {
  const key = `${generation}/${i18n.locale}`;
  const known = analyzed.get(key);
  if (known?.raw === raw) return known.result;
  const result = analyze(raw, generation, i18n);
  analyzed.set(key, { raw, result });
  return result;
}

export async function readState() {
  const [accessState, { generation, unsure }] = await Promise.all([
    configAccess(),
    detectGeneration(),
  ]);
  if (accessState.state === "missing")
    return { access: accessState, generation, file: null };
  const { outdated, legacy, ...file } = analysis(
    await readConfig(),
    generation,
    await getI18n(),
  );
  return {
    access: accessState,
    generation,
    file: {
      ...file,
      /**
       * needed: Headscale does not start with this file. maybe: This could
       * be the reason why it is not running right now.
       */
      upgrade: outdated
        ? ("needed" as const)
        : unsure && legacy
          ? ("maybe" as const)
          : null,
      records: await readRecords(file.values),
      restartPending: (await getSetting("config.restartPending")) ?? false,
    },
  };
}

/** Address for devices; falls back to the internal one. */
export function publicUrl(
  state: Awaited<ReturnType<typeof readState>> | null,
  internal: string | null = null,
): string | null {
  const url = state?.file?.values.server_url?.value;
  return (
    env.HEADSCALE_PUBLIC_URL?.replace(/\/+$/, "") ??
    (typeof url === "string" && url ? url : internal)
  );
}

function build(raw: string, generation: Generation, edit: Edit): string {
  const text = modern(raw, generation);
  return edit.kind === "text"
    ? restoreSecrets(edit.text, text)
    : applyChanges(text, generation, edit.changes);
}

const summarize = (edit: Edit, upgraded: Generation | undefined) =>
  writeSummary({
    upgraded,
    ...(edit.kind === "text"
      ? { manual: true }
      : { changes: Object.keys(edit.changes) }),
  });

const reasonOf = (error: unknown, { t }: I18n) =>
  error instanceof ConfigError ? error.explain(t) : (error as Error).message;

const canSave = async (before: string, generation: Generation) => {
  const values = readValues(modern(before, generation), generation);
  return (await backupAccess(values)).state === "ok" ? values : null;
};

async function upgradeNotes(
  text: string,
  generation: Generation,
  { t, listing }: I18n,
): Promise<string[]> {
  const { ignored, randomPort } = upgrade(text, generation);
  return [
    t(
      (await canSave(text, generation))
        ? "errors.upgradeSaved"
        : "errors.upgradeDatabase",
      { version: generation },
    ),
    ...(randomPort ? [t("errors.upgradeRandomPort")] : []),
    ...(ignored.length
      ? [
          t("errors.upgradeIgnored", {
            names: listing(ignored),
            n: ignored.length,
          }),
        ]
      : []),
  ];
}

export type Preview = {
  diff: string;
  problems: ConfigProblem[];
  risks: string[];
  unchanged: boolean;
};

export async function preview(edit: Edit): Promise<Preview> {
  const i18n = await getI18n();
  const generation = await currentGeneration();
  const before = await readConfig();
  let after: string;
  try {
    after = build(before, generation, edit);
  } catch (error) {
    return {
      diff: "",
      risks: [],
      unchanged: false,
      problems: [{ key: null, message: reasonOf(error, i18n) }],
    };
  }
  const problems = blockingProblems(
    modern(before, generation),
    after,
    generation,
    i18n,
  );
  const changed: Option[] =
    edit.kind === "changes"
      ? Object.keys(edit.changes).flatMap((k) => OPTION[k] ?? [])
      : problems.length
        ? []
        : changedOptions(modern(before, generation), after, generation);
  return {
    diff: maskedDiff(before, after, i18n),
    problems,
    risks: [
      ...(outdated(before, generation)
        ? await upgradeNotes(before, generation, i18n)
        : []),
      ...new Set(
        changed.flatMap((o) => (o.risk ? i18n.t(`risks.${o.risk}`) : [])),
      ),
    ],
    unchanged: before === after,
  };
}

function changedOptions(before: string, after: string, generation: Generation) {
  const [a, b] = [
    readValues(before, generation),
    readValues(after, generation),
  ];
  return Object.keys(b)
    .filter((k) => JSON.stringify(a[k]?.value) !== JSON.stringify(b[k]?.value))
    .flatMap((k) => OPTION[k] ?? []);
}

/**
 * Diff without secrets. If only a secret changes, both sides would be the same,
 * so this is noted separately.
 */
function maskedDiff(before: string, after: string, { t }: I18n): string {
  if (before === after) return "";
  const safe = (text: string) =>
    parseDocument(text).errors.length ? text : redact(text);
  const patch = patchOf(safe(before), safe(after));
  return patch.trim() ? patch : ` ${t("errors.secretReplaced")}`;
}

export type ApplyResult =
  | { outcome: "applied" }
  /** Saved, but the restart has to be done by hand. */
  | { outcome: "saved" }
  | { outcome: "invalid"; problems: ConfigProblem[] }
  /** Headscale did not come up, the old state is running again. */
  | { outcome: "rolled_back"; reason: string }
  /**
   * `kept`: the new file stays, because the old one certainly does not work.
   */
  | { outcome: "failed"; reason: string; kept?: boolean };

export class ConfigConflict extends Error {
  constructor() {
    super("config.yaml changed");
  }
}

export const apply = (
  edit: Edit,
  baseHash: string,
  actor: string,
): Promise<ApplyResult> =>
  exclusive(async () => {
    const i18n = await getI18n();
    const generation = await currentGeneration();
    const before = await readConfig();
    if (hash(before) !== baseHash) throw new ConfigConflict();

    let after: string;
    try {
      after = build(before, generation, edit);
    } catch (error) {
      return {
        outcome: "invalid",
        problems: [{ key: null, message: reasonOf(error, i18n) }],
      };
    }
    if (before === after) return { outcome: "applied" };

    const problems = blockingProblems(
      modern(before, generation),
      after,
      generation,
      i18n,
    );
    if (problems.length) return { outcome: "invalid", problems };

    working("check");
    const verdict = await checkWithHeadscale(after, generation);
    if (verdict && !verdict.ok)
      return {
        outcome: "invalid",
        problems: [{ key: null, message: verdict.message }],
      };

    const upgraded = outdated(before, generation);
    // The new version converts the database, and there is no way back from that.
    const values = upgraded && (await canSave(before, generation));
    if (values) {
      working("save");
      try {
        await takeBackup({ reason: "upgrade", by: actor, values });
      } catch (error) {
        return {
          outcome: "invalid",
          problems: [{ key: null, message: (error as Error).message }],
        };
      }
    }
    return swap(
      before,
      after,
      summarize(edit, upgraded ? generation : undefined),
      actor,
      !upgraded,
    );
  });

export const restoreRevision = (id: string, actor: string) =>
  exclusive(async (): Promise<ApplyResult> => {
    const revision = await db.configRevision.findUniqueOrThrow({
      where: { id },
    });
    const generation = await currentGeneration();
    const current = await readConfig();
    const target = modern(decrypt(revision.before), generation);
    if (current === target) return { outcome: "applied" };
    const problems = blockingProblems(
      modern(current, generation),
      target,
      generation,
      await getI18n(),
    );
    if (problems.length) return { outcome: "invalid", problems };
    working("check");
    const verdict = await checkWithHeadscale(target, generation);
    if (verdict && !verdict.ok)
      return {
        outcome: "invalid",
        problems: [{ key: null, message: verdict.message }],
      };
    return swap(
      current,
      target,
      writeSummary({ restored: revision.summary }),
      actor,
      !outdated(current, generation),
    );
  });

export async function revisionDiff(id: string): Promise<string> {
  const revision = await db.configRevision.findUniqueOrThrow({ where: { id } });
  return maskedDiff(
    decrypt(revision.before),
    decrypt(revision.after),
    await getI18n(),
  );
}

/**
 * Places the candidate next to the real file, so that relative paths are
 * correct.
 */
async function checkWithHeadscale(text: string, generation: Generation) {
  const name = `.headscale-ui-${randomUUID().slice(0, 8)}.yaml`;
  const file = join(dirname(env.HEADSCALE_CONFIG_PATH), name);
  try {
    const { mode, uid, gid } = await stat(env.HEADSCALE_CONFIG_PATH);
    // If Headscale runs as a different user, that user needs the same read
    // permissions as for the real file.
    await writeFile(file, text, { mode: mode & 0o777, flag: "wx" });
    await chown(file, uid, gid).catch(() => undefined);
  } catch {
    return null;
  }
  try {
    const verdict = await checkConfigFile(
      join(dirname(headscaleConfigPath()), name),
      generation,
    );
    return verdict?.ok
      ? ((await recordsVerdict(text, generation)) ?? verdict)
      : verdict;
  } finally {
    await rm(file, { force: true });
  }
}

/**
 * From 0.30 on, Headscale does not start with an invalid custom name, but
 * "check config" does not check that file. null: nothing to complain about.
 */
async function recordsVerdict(text: string, generation: Generation) {
  if (generation !== "0.30") return null;
  const path = readValues(text, generation)["dns.extra_records_path"]?.value;
  if (typeof path !== "string" || !path) return null;
  const verdict = await checkRecordsFile(
    isAbsolute(path) ? path : join(dirname(headscaleConfigPath()), path),
  );
  if (!verdict || verdict.ok) return null;
  const { t } = await getI18n();
  return {
    ok: false,
    message: `${t("errors.badRecord")}\n${verdict.message.replaceAll(path, basename(path))}`,
  };
}

/** Do not stop a running Headscale if it would no longer start afterwards. */
export async function restartBlocker(): Promise<string | null> {
  const connection = await getConnection();
  if (!connection) return null;
  const text = await readConfig().catch(() => "");
  const generation = await currentGeneration();
  const { t } = await getI18n();
  if (outdated(text, generation))
    return t("errors.convertFirst", { version: generation });
  try {
    await http(connection.url)("/health", { timeoutMs: 2000 });
  } catch {
    return null;
  }
  // Someone may have edited the file by hand since the last start.
  const verdict = await checkConfigFile(headscaleConfigPath(), generation);
  if (verdict && !verdict.ok)
    return t("errors.configBroken", { reason: verdict.message });
  return (await recordsVerdict(text, generation))?.message ?? null;
}

/**
 * Write to the same file instead of renaming: with individually mounted files
 * (Docker), renaming would fail or detach the mount.
 */
const writeConfig = (text: string) =>
  writeFile(env.HEADSCALE_CONFIG_PATH, text, "utf8");

async function swap(
  before: string,
  after: string,
  summary: string,
  actor: string,
  /** false: Headscale certainly does not start with the old state either. */
  canRollBack: boolean,
): Promise<ApplyResult> {
  const control = controller();
  const revision = await db.configRevision.create({
    data: {
      actor,
      summary,
      before: encrypt(before),
      after: encrypt(after),
      outcome: "failed",
    },
  });
  const finish = async (result: ApplyResult): Promise<ApplyResult> => {
    const reason = "reason" in result ? result.reason : undefined;
    await db.configRevision.update({
      where: { id: revision.id },
      data: { outcome: result.outcome, detail: reason },
    });
    await audit(actor, "config.apply", summary, result.outcome);
    forgetConnection();
    return result;
  };

  await writeConfig(after);
  if (!control.canRestart) {
    await setSetting("config.restartPending", true);
    return finish({ outcome: "saved" });
  }

  // A service that is currently crashing often makes the restart command fail.
  const problem = await restartAndWait({ lenient: !canRollBack });
  if (!problem) {
    await setSetting("config.restartPending", false);
    return finish({ outcome: "applied" });
  }

  if (!canRollBack)
    return finish({
      outcome: "failed",
      reason: problem,
      kept: true,
    });

  await writeConfig(before);
  const { t } = await getI18n();
  const second = await restartAndWait({ lenient: true, undo: true });
  return finish(
    second
      ? {
          outcome: "failed",
          reason: `${problem}\n\n${t("errors.oldFailsToo", { reason: second })}`,
        }
      : { outcome: "rolled_back", reason: problem },
  );
}

/** Why the last start failed. null: unknown. */
export async function crashReason(): Promise<string | null> {
  const logs = await controller()
    .logs?.()
    .catch(() => "");
  // After a successful start, an older error no longer counts.
  const last = logs?.slice(Math.max(0, logs.lastIndexOf("starting headscale")));
  if (!last || !/^Error: /m.test(last)) return null;
  const reason = explain(last);
  if (!reason.includes("parsing policy: ")) return reason;
  if ((await currentGeneration()) !== "0.30") return reason;
  const values = readValues(await readConfig().catch(() => ""), "0.30");
  if (values["policy.mode"]?.value !== "database") return reason;
  const i18n = await getI18n();
  const { t } = i18n;
  const direct = "--force --bypass-server-and-access-database-directly";
  return `${t("errors.policyRejected")}\n${explainPolicyError(reason.replace(/^.*?(?=parsing policy: )/s, ""), i18n)}\n\n${t("errors.policyRejectedFix")}\nheadscale policy get ${direct} > policy.hujson\nheadscale policy set policy.hujson ${direct}`;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Restarts and waits for a stable sign of life. null: all good. With `lenient`
 * only the sign of life counts: after a crash, the restart command often
 * reports an error even though the service then comes back.
 */
export async function restartAndWait({
  lenient = false,
  undo = false,
  url,
  work,
}: {
  lenient?: boolean;
  undo?: boolean;
  /** Where Headscale will answer, if this interface is not connected yet. */
  url?: string;
  /** Takes place while Headscale is not running, see `Controller`. */
  work?: () => Promise<void>;
} = {}): Promise<string | null> {
  const { t } = await getI18n();
  const control = controller();
  const timeoutMs = control.patienceMs;
  let failure: string | null = null;
  working("restart", { undo });
  try {
    await control.restart(work);
  } catch (error) {
    failure = (error as Error).message;
    if (!lenient) return failure;
  }
  const address = url ?? (await getConnection())?.url;
  if (!address) return failure;

  working("wait", { limitMs: timeoutMs, undo });
  const deadline = Date.now() + timeoutMs;
  let healthy = 0;
  // The old process may still respond briefly, so only a series of good
  // responses counts.
  await sleep(1000);
  while (Date.now() < deadline) {
    try {
      await http(address)("/health", { timeoutMs: 2000 });
      if (++healthy >= 4) return null;
    } catch (error) {
      // This is how Headscale responds when it speaks HTTPS itself. Waiting
      // does not help.
      if ((error as Error).message.includes("HTTP request to an HTTPS server"))
        return t("errors.nowHttps", { url: address });
      healthy = 0;
    }
    await sleep(500);
  }
  // The reason in the log says more than a failed restart command.
  const crash = await crashReason();
  if (crash) return crash;
  if (failure) return failure;
  const logs = await control.logs?.().catch(() => "");
  return logs
    ? explain(logs)
    : t("errors.notBack", { seconds: timeoutMs / 1000, url: address });
}

// --- Custom DNS names in a file (without restart) --------------------------

/** If the file is elsewhere for the interface, the environment has the path. */
const recordsFile = (path: string) =>
  env.HEADSCALE_DNS_RECORDS_PATH ?? localPath(path);

type RecordsState =
  | { store: "config" }
  | {
      store: "file";
      path: string;
      writable: boolean;
      records: DnsRecord[];
      /** Fields with which Headscale does not start from 0.30 on. */
      unknownFields: string[];
      error?: string;
    };

async function readRecords(values: Values): Promise<RecordsState> {
  const path = values["dns.extra_records_path"]?.value;
  if (typeof path !== "string" || !path) return { store: "config" };
  const file = recordsFile(path);
  const { t } = await getI18n();
  const unusable = (error: string): RecordsState => ({
    store: "file",
    path,
    writable: false,
    records: [],
    unknownFields: [],
    error,
  });
  try {
    const content = await readFile(file, "utf8");
    // JSON is valid YAML, so this covers all formats of 0.30.
    const parsed = parseRecords(
      content.trim() ? parseDocument(content).toJS() : undefined,
    );
    if (!parsed) return unusable(t("errors.recordsNoList", { file }));
    const writable = await access(file, constants.W_OK).then(
      () => file.endsWith(".json"),
      () => false,
    );
    return {
      store: "file",
      path,
      writable,
      ...parsed,
    };
  } catch {
    return unusable(t("errors.recordsUnreadable", { file }));
  }
}

export const saveRecords = (records: DnsRecord[], actor: string) =>
  exclusive(async () => {
    const i18n = await getI18n();
    const { values } = analysis(
      await readConfig(),
      await currentGeneration(),
      i18n,
    );
    const state = await readRecords(values);
    if (state.store !== "file" || !state.writable)
      throw new Explained(i18n.t("errors.recordsNotWritable"));
    // What is already there may stay. Otherwise, with several unusable records,
    // none could be removed individually.
    const problem = newRecords(state.records, records)
      .map((record) => checkRecord(record, i18n))
      .find(Boolean);
    if (problem) throw new Explained(problem);
    await writeFile(
      recordsFile(state.path),
      JSON.stringify(records, null, 2) + "\n",
    );
    await audit(actor, "dns.records", undefined, String(records.length));
  });

/** Creates the file and returns the changes that enable it. */
export async function prepareRecordsFile(): Promise<Changes> {
  // Only whoever mounted this file knows where Headscale sees it.
  if (env.HEADSCALE_DNS_RECORDS_PATH)
    throw new Explained((await getI18n()).t("errors.recordsPathByHand"));
  const generation = await currentGeneration();
  const values = readValues(await readConfig(), generation);
  const current = values["dns.extra_records"]?.value;
  const path = join(dirname(headscaleConfigPath()), "extra-records.json");
  try {
    await writeFile(
      localPath(path),
      JSON.stringify(Array.isArray(current) ? current : [], null, 2) + "\n",
      { mode: 0o644 },
    );
  } catch {
    const { t } = await getI18n();
    throw new Explained(
      t("errors.recordsNotCreatable", { path: localPath(path) }),
    );
  }
  return { "dns.extra_records": null, "dns.extra_records_path": path };
}
