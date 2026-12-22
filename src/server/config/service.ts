import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { access, chown, readFile, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative } from "node:path";
import { createTwoFilesPatch } from "diff";
import { parseDocument } from "yaml";

import type { I18n } from "~/i18n";
import { getI18n } from "~/i18n/server";
import { writeSummary } from "~/lib/audit-text";
import type { Generation } from "~/lib/headscale-types";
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
import { newRecords, parseRecords, type DnsRecord } from "~/lib/config/records";
import { needsUpgrade, upgrade } from "~/lib/config/upgrade";
import { audit } from "~/server/audit";
import { explainPolicyError } from "~/lib/policy/errors";
import {
  checkConfigFile,
  checkRecordsFile,
  controller,
  explain,
  headscaleConfigPath,
  installedVersions,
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
  /** Ganze Datei aus der Textansicht, Geheimnisse verdeckt. */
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
 * Merkt sich die zuletzt gesehene Version. Läuft Headscale gerade nicht, muss
 * die Konfiguration trotzdem lesbar und reparierbar bleiben. Gerade nach dem
 * Update auf 0.30 startet es mit der alten Datei nicht; dann verraten das
 * Programm oder sein Protokoll die neue Version.
 */
async function detectGeneration(): Promise<{
  generation: Generation;
  /** Headscale läuft nicht, und nichts verrät, welche Version es ist. */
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
    // Zurück auf 0.29 geht nicht, weil 0.30 die Datenbank umbaut.
    if (known === "0.30") return { generation: known, unsure: false };
    const seen = (await installedVersions()).map(generationOf);
    return {
      generation: seen.includes("0.30") ? "0.30" : known,
      unsure: seen.length === 0,
    };
  }
}

export const currentGeneration = async () =>
  (await detectGeneration()).generation;

const outdated = (text: string, generation: Generation) =>
  generation === "0.30" && needsUpgrade(text);

/**
 * Der Stand, mit dem die Oberfläche arbeitet. Eine Datei von 0.29 gilt unter
 * 0.30 als schon umgestellt; die nächste Übernahme schreibt sie auch so.
 */
const modern = (text: string, generation: Generation) =>
  outdated(text, generation) ? upgrade(text).text : text;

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
       * needed: Headscale 0.30 startet mit dieser Datei nicht. maybe: Das
       * könnte der Grund sein, warum es gerade nicht läuft.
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

function build(raw: string, generation: Generation, edit: Edit): string {
  const text = modern(raw, generation);
  return edit.kind === "text"
    ? restoreSecrets(edit.text, text)
    : applyChanges(text, generation, edit.changes);
}

const summarize = (edit: Edit, upgraded: boolean) =>
  writeSummary({
    upgraded: upgraded || undefined,
    ...(edit.kind === "text"
      ? { manual: true }
      : { changes: Object.keys(edit.changes) }),
  });

const reasonOf = (error: unknown, { t }: I18n) =>
  error instanceof ConfigError ? error.explain(t) : (error as Error).message;

function upgradeNotes(text: string, { t, listing }: I18n): string[] {
  const { ignored } = upgrade(text);
  return [
    t("errors.upgradeDatabase"),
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
      ...(outdated(before, generation) ? upgradeNotes(before, i18n) : []),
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
 * Unterschied ohne Geheimnisse. Ändert sich nur ein Geheimnis, wären beide
 * Seiten gleich; das wird deshalb eigens vermerkt.
 */
function maskedDiff(before: string, after: string, { t }: I18n): string {
  if (before === after) return "";
  const safe = (text: string) =>
    parseDocument(text).errors.length ? text : redact(text);
  const patch = createTwoFilesPatch(
    "config.yaml",
    "config.yaml",
    safe(before),
    safe(after),
    undefined,
    undefined,
    { context: 2 },
  )
    .split("\n")
    .slice(4)
    .join("\n");
  return patch.trim() ? patch : ` ${t("errors.secretReplaced")}`;
}

export type ApplyResult =
  | { outcome: "applied" }
  /** Gespeichert, aber der Neustart muss von Hand erfolgen. */
  | { outcome: "saved" }
  | { outcome: "invalid"; problems: ConfigProblem[] }
  /** Headscale kam nicht hoch, der alte Stand läuft wieder. */
  | { outcome: "rolled_back"; reason: string }
  /** `kept`: Die neue Datei bleibt stehen, weil die alte sicher nicht geht. */
  | { outcome: "failed"; reason: string; kept?: boolean };

let queue: Promise<unknown> = Promise.resolve();
/** Nie zwei Änderungen gleichzeitig: Beide würden dieselbe Datei schreiben. */
function exclusive<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work, work);
  queue = run.catch(() => undefined);
  return run;
}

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

    const verdict = await checkWithHeadscale(after, generation);
    if (verdict && !verdict.ok)
      return {
        outcome: "invalid",
        problems: [{ key: null, message: verdict.message }],
      };

    const upgraded = outdated(before, generation);
    return swap(before, after, summarize(edit, upgraded), actor, !upgraded);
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

/** Legt die Kandidatin neben die echte Datei, damit relative Pfade stimmen. */
async function checkWithHeadscale(text: string, generation: Generation) {
  const name = `.headscale-ui-${randomUUID().slice(0, 8)}.yaml`;
  const file = join(dirname(env.HEADSCALE_CONFIG_PATH), name);
  try {
    const { mode, uid, gid } = await stat(env.HEADSCALE_CONFIG_PATH);
    // Läuft Headscale unter einem anderen Benutzer, braucht er dieselben
    // Leserechte wie bei der echten Datei.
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
 * Ab 0.30 startet Headscale mit einem ungültigen eigenen Namen nicht, prüft die
 * Datei bei "check config" aber nicht mit. null: nichts zu beanstanden.
 */
async function recordsVerdict(text: string, generation: Generation) {
  if (generation === "0.29") return null;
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

/** Ein laufendes Headscale nicht anhalten, wenn es danach nicht mehr startet. */
export async function restartBlocker(): Promise<string | null> {
  const connection = await getConnection();
  if (!connection) return null;
  const text = await readConfig().catch(() => "");
  if (outdated(text, await currentGeneration()))
    return (await getI18n()).t("errors.convertFirst");
  try {
    await http(connection.url)("/health", { timeoutMs: 2000 });
    const verdict = await recordsVerdict(
      await readConfig(),
      await currentGeneration(),
    );
    return verdict?.message ?? null;
  } catch {
    return null;
  }
}

/**
 * In dieselbe Datei schreiben statt umbenennen: Bei einzeln eingebundenen
 * Dateien (Docker) würde Umbenennen scheitern oder die Einbindung lösen.
 */
const writeConfig = (text: string) =>
  writeFile(env.HEADSCALE_CONFIG_PATH, text, "utf8");

async function swap(
  before: string,
  after: string,
  summary: string,
  actor: string,
  /** false: Mit dem alten Stand startet Headscale sicher auch nicht. */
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

  // Ein Dienst, der gerade abstürzt, lässt den Neustart-Befehl oft scheitern.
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
  const second = await restartAndWait({ lenient: true });
  return finish(
    second
      ? {
          outcome: "failed",
          reason: `${problem}\n\n${t("errors.oldFailsToo", { reason: second })}`,
        }
      : { outcome: "rolled_back", reason: problem },
  );
}

/** Woran der letzte Start gescheitert ist. null: nicht bekannt. */
export async function crashReason(): Promise<string | null> {
  const logs = await controller()
    .logs?.()
    .catch(() => "");
  // Nach einem gelungenen Start zählt ein älterer Fehler nicht mehr.
  const last = logs?.slice(Math.max(0, logs.lastIndexOf("starting headscale")));
  if (!last || !/^Error: /m.test(last)) return null;
  const reason = explain(last);
  if (!reason.includes("parsing policy: ")) return reason;
  if ((await currentGeneration()) === "0.29") return reason;
  const values = readValues(await readConfig().catch(() => ""), "0.30");
  if (values["policy.mode"]?.value !== "database") return reason;
  const i18n = await getI18n();
  const { t } = i18n;
  const direct = "--force --bypass-server-and-access-database-directly";
  return `${t("errors.policyRejected")}\n${explainPolicyError(reason.replace(/^.*?(?=parsing policy: )/s, ""), i18n)}\n\n${t("errors.policyRejectedFix")}\nheadscale policy get ${direct} > policy.hujson\nheadscale policy set policy.hujson ${direct}`;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Startet neu und wartet auf ein stabiles Lebenszeichen. null: alles gut.
 * Mit `lenient` zählt nur das Lebenszeichen: Nach einem Absturz meldet der
 * Neustart-Befehl oft einen Fehler, obwohl der Dienst danach wiederkommt.
 */
export async function restartAndWait({ lenient = false } = {}): Promise<
  string | null
> {
  // Unter 60 Sekunden bleiben, sonst gibt ein vorgeschalteter Proxy auf.
  const timeoutMs = 25_000;
  const { t } = await getI18n();
  const control = controller();
  let failure: string | null = null;
  try {
    await control.restart();
  } catch (error) {
    failure = (error as Error).message;
    if (!lenient) return failure;
  }
  const connection = await getConnection();
  if (!connection) return failure;

  const deadline = Date.now() + timeoutMs;
  let healthy = 0;
  // Der alte Prozess kann noch kurz antworten, deshalb zählt erst eine Reihe
  // guter Antworten.
  await sleep(1000);
  while (Date.now() < deadline) {
    try {
      await http(connection.url)("/health", { timeoutMs: 2000 });
      if (++healthy >= 4) return null;
    } catch (error) {
      // So antwortet Headscale, wenn es selbst HTTPS spricht. Warten hilft nicht.
      if ((error as Error).message.includes("HTTP request to an HTTPS server"))
        return t("errors.nowHttps", { url: connection.url });
      healthy = 0;
    }
    await sleep(500);
  }
  // Der Grund im Protokoll sagt mehr als ein gescheiterter Neustart-Befehl.
  const crash = await crashReason();
  if (crash) return crash;
  if (failure) return failure;
  const logs = await control.logs?.().catch(() => "");
  return logs
    ? explain(logs)
    : t("errors.notBack", { seconds: timeoutMs / 1000, url: connection.url });
}

// --- Eigene DNS-Namen in einer Datei (ohne Neustart) -----------------------

/** Übersetzt einen Pfad aus Sicht von Headscale in die Sicht der Oberfläche. */
export function localPath(path: string): string {
  const theirs = dirname(headscaleConfigPath());
  const absolute = isAbsolute(path) ? path : join(theirs, path);
  const inside = relative(theirs, absolute);
  return inside.startsWith("..") || isAbsolute(inside)
    ? absolute
    : join(dirname(env.HEADSCALE_CONFIG_PATH), inside);
}

type RecordsState =
  | { store: "config" }
  | {
      store: "file";
      path: string;
      writable: boolean;
      records: DnsRecord[];
      /** Felder, mit denen Headscale ab 0.30 nicht startet. */
      unknownFields: string[];
      error?: string;
    };

async function readRecords(values: Values): Promise<RecordsState> {
  const path = values["dns.extra_records_path"]?.value;
  if (typeof path !== "string" || !path) return { store: "config" };
  const file = localPath(path);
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
    // JSON ist gültiges YAML, damit sind alle Formate von 0.30 abgedeckt.
    const parsed = parseRecords(
      content.trim() ? parseDocument(content).toJS() : undefined,
    );
    if (!parsed) return unusable(t("errors.recordsNoList", { file }));
    const writable = await access(file, constants.W_OK).then(
      () => path.endsWith(".json"),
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
      throw new Error(i18n.t("errors.recordsNotWritable"));
    // Was schon drinsteht, darf bleiben. Sonst ließe sich von mehreren
    // unbrauchbaren Einträgen keiner einzeln entfernen.
    const problem = newRecords(state.records, records)
      .map((record) => checkRecord(record, i18n))
      .find(Boolean);
    if (problem) throw new Error(problem);
    await writeFile(
      localPath(state.path),
      JSON.stringify(records, null, 2) + "\n",
    );
    await audit(actor, "dns.records", undefined, String(records.length));
  });

/** Legt die Datei an und liefert die Änderungen, die sie einschalten. */
export async function prepareRecordsFile(): Promise<Changes> {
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
    throw new Error(t("errors.recordsNotCreatable", { path: localPath(path) }));
  }
  return { "dns.extra_records": null, "dns.extra_records_path": path };
}
