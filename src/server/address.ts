import "server-only";

import { copyFile } from "node:fs/promises";
import { join } from "node:path";

import { getI18n } from "~/i18n/server";
import {
  family,
  moveAddress,
  problemWithAddress,
  type NewAddress,
} from "~/lib/address";
import type { Values } from "~/lib/config/document";
import { filesIn } from "~/lib/config/files";
import { parseRecords } from "~/lib/config/records";
import { audit } from "~/server/audit";
import { replaceFiles } from "~/server/backup";
import { DATABASE, type Stored } from "~/server/backup/archive";
import {
  copyDatabase,
  finishCopy,
  writeAddresses,
} from "~/server/backup/database";
import { inWorkFolder, takeBackup } from "~/server/backup/take";
import { exclusive, working } from "~/server/config/progress";
import {
  apply,
  readState,
  restartBlocker,
  saveRecords,
} from "~/server/config/service";
import { absolute, controller } from "~/server/control";
import { Explained } from "~/server/explained";
import { forgetConnection, headscale } from "~/server/headscale";
import { log } from "~/server/log";
import { savePolicy } from "~/server/policy";

/** Where the addresses of devices come from. */
function rangesIn(values: Values) {
  const range = (key: string) => {
    const value = values[key]?.value;
    return typeof value === "string" && value ? value : null;
  };
  return { v4: range("prefixes.v4"), v6: range("prefixes.v6") };
}

/**
 * Headscale cannot do this itself, and it must not be running while someone
 * else writes to its database. null: not possible here.
 */
async function databaseOf(values: Values): Promise<string | null> {
  const { canStop, files } = controller();
  const { database } = filesIn(values);
  return canStop && database && (await files.size(database)) !== null
    ? database
    : null;
}

/** null: addresses cannot be changed here. */
export async function addressRanges() {
  const { file } = await readState();
  return file && (await databaseOf(file.values).catch(() => null))
    ? rangesIn(file.values)
    : null;
}

/** Also says whether everything that contained the old address has moved. */
export async function changeAddress(
  id: string,
  changes: NewAddress[],
  actor: string,
) {
  const name = await exclusive(() => change(id, changes, actor));
  await audit(
    actor,
    "node.address",
    name,
    changes.map(({ from, to }) => `${from} → ${to}`).join(", "),
  );
  const moved = (work: Promise<void>) =>
    work.then(
      () => true,
      (error: unknown) => {
        log.warn("address", "the old address is still in use", { error });
        return false;
      },
    );
  return {
    rules: await moved(moveRules(changes, actor)),
    names: await moved(moveNames(changes, actor)),
  };
}

async function change(id: string, changes: NewAddress[], actor: string) {
  const i18n = await getI18n();
  const { t } = i18n;
  const nodes = await (await headscale()).nodes();
  const node = nodes.find((n) => n.id === id);
  if (!node) throw new Explained(t("devices.gone"));
  const values = (await readState()).file?.values;
  const database = values && (await databaseOf(values));
  if (!database) throw new Explained(t("errors.ipImpossible"));

  const ranges = rangesIn(values);
  const taken = new Map(
    nodes.flatMap((n) =>
      n === node ? [] : n.addresses.map((a) => [a, n.name] as const),
    ),
  );
  for (const { from, to } of changes) {
    if (!node.addresses.includes(from))
      throw new Explained(t("errors.ipConflict"));
    const range = ranges[family(from)] ?? "";
    const problem = problemWithAddress(to, range, taken, i18n);
    if (problem) throw new Explained(problem);
  }

  working("check");
  const blocker = await restartBlocker();
  if (blocker) throw new Explained(blocker);
  working("save");
  await takeBackup({ reason: "address", by: actor, values });
  await inWorkFolder(async (place) => {
    const [old, next] = [join(place, "old"), join(place, "next")];
    let before: Stored[] = [];
    const swap = async () => {
      // Headscale has written to it since the backup, at the latest on stopping.
      const owner = await copyDatabase(controller().files, database, old);
      if (!owner)
        throw new Explained(t("errors.fileMissing", { path: database }));
      await finishCopy(old);
      await copyFile(old, next);
      await writeAddresses(next, id, changes);
      const file = { name: DATABASE, path: absolute(database), ...owner };
      before = [{ ...file, from: old }];
      return [{ ...file, from: next }];
    };
    const problem =
      (await replaceFiles(swap, place)) ??
      (await confirm(id, changes).catch((error: Error) => error.message));
    if (!problem) return;
    // Nothing has been written yet.
    if (!before.length) throw new Explained(problem);
    const second = await replaceFiles(before, place, { undo: true });
    forgetConnection();
    throw new Explained(
      second
        ? `${problem}\n\n${t("errors.oldFailsToo", { reason: second })}`
        : `${t("errors.ipUndone")}\n\n${problem}`,
    );
  });
  return node.name;
}

/** null: Headscale has understood it. */
async function confirm(id: string, changes: NewAddress[]) {
  forgetConnection();
  const nodes = await (await headscale()).nodes();
  const node = nodes.find((n) => n.id === id);
  return changes.every(({ to }) => node?.addresses.includes(to))
    ? null
    : (await getI18n()).t("errors.ipIgnored");
}

async function moveRules(changes: NewAddress[], actor: string) {
  const { text } = await (await headscale()).policy();
  const next = changes.reduce(
    (rest, { from, to }) => moveAddress(rest, from, to),
    text,
  );
  if (next !== text)
    await savePolicy(next, { actor, previous: text, why: "moved" });
}

async function moveNames(changes: NewAddress[], actor: string) {
  const { file } = await readState();
  if (!file) return;
  const inFile = file.records.store === "file" ? file.records.records : null;
  const names =
    inFile ??
    parseRecords(file.values["dns.extra_records"]?.value ?? undefined)
      ?.records ??
    [];
  if (!names.some(({ value }) => changes.some(({ from }) => from === value)))
    return;
  const next = names.map((name) => ({
    ...name,
    value: changes.find(({ from }) => from === name.value)?.to ?? name.value,
  }));
  if (inFile) return saveRecords(next, actor);
  const result = await apply(
    { kind: "changes", changes: { "dns.extra_records": next } },
    file.hash,
    actor,
  );
  if (result.outcome !== "applied") throw new Error(result.outcome);
}
