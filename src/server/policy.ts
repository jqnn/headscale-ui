import "server-only";

import { TRPCError } from "@trpc/server";

import type { I18n } from "~/i18n";
import { getI18n } from "~/i18n/server";
import { patchOf } from "~/lib/diff";
import { atLeast, type HsPolicy, type HsUser } from "~/lib/headscale-types";
import {
  bansOf,
  brokenBans,
  sameBan,
  withoutTests,
  withTests,
  type Ban,
} from "~/lib/policy/bans";
import { comparePolicies, type PolicyChange } from "~/lib/policy/changes";
import { selectorText } from "~/lib/policy/describe";
import { explainPolicyError } from "~/lib/policy/errors";
import type { Way } from "~/lib/policy/evaluate";
import { listRules, parsePolicy, type Policy } from "~/lib/policy/model";
import { audit } from "~/server/audit";
import type { readState } from "~/server/config/service";
import { db } from "~/server/db";
import {
  headscale,
  HeadscaleError,
  type HeadscaleClient,
} from "~/server/headscale";
import { decrypt, encrypt } from "~/server/secrets";

export type PolicyWrite = {
  /** Who changes the rules, or `ITSELF`. */
  actor: string;
  /** The text that the change is based on. */
  previous?: string;
  why?: PolicyChange["why"];
  /** The rules stay the same and only get to another place. */
  moved?: boolean;
};

/** Pages and background work are bundled separately, but share one queue. */
const shared = globalThis as { policyQueue?: Promise<unknown> };

/**
 * The only way in which this interface changes access rules. Headscale forgets
 * the previous state, so it is kept here. One change after the other: each one
 * is based on the state before it.
 */
export function writePolicy(next: string, write: PolicyWrite) {
  const job = (shared.policyQueue ?? Promise.resolve()).then(() =>
    run(next, write),
  );
  shared.policyQueue = job.catch(() => undefined);
  return job;
}

async function run(next: string, { actor, previous, why, moved }: PolicyWrite) {
  const i18n = await getI18n();
  const client = await headscale();
  const { text: before } = await client.policy();
  if (previous !== undefined && before !== previous)
    throw new TRPCError({
      code: "CONFLICT",
      message: i18n.t("errors.policyConflict"),
    });
  // Whoever copies the rules from the command line has the tests in them, too.
  const after = withoutTests(next.trim() ? next : "{}");
  if (after === before) return null;
  const tested = await withBans(moved ? after : before, after, client);
  await client
    .setPolicy(tested)
    .catch((cause: unknown) => {
      // Access ends even if Headscale sees something that is banned.
      if (why !== "expired" || tested === after) throw cause;
      return client.setPolicy(after);
    })
    .catch((cause: unknown) => {
      if (!(cause instanceof HeadscaleError)) throw cause;
      const message = explainPolicyError(cause.message, i18n);
      // Some versions answer mistakes in the rules with 500, too. Once
      // explained, they are not a failure of Headscale.
      throw new HeadscaleError(
        message,
        message !== cause.message && cause.status >= 500 ? 400 : cause.status,
      );
    });
  const change: PolicyChange = { ...comparePolicies(before, after), why };
  await remember(before, after, actor, change);
  return change;
}

/**
 * Refuses rules that newly allow what is banned. From 0.29 on, Headscale also
 * gets tests, so that it does the same when someone changes the rules elsewhere.
 */
export async function withBans(
  before: string,
  after: string,
  client: HeadscaleClient,
): Promise<string> {
  const bans = bansOf(after);
  if (!bans.length) return after;
  const [nodes, users] = await Promise.all([client.nodes(), client.users()]);
  const net = { nodes, users };
  const { policy } = parsePolicy(after);
  const ways = brokenBans(policy, bans, net);
  const fresh = ways.findIndex(
    // What is broken already must not stand in the way of repairing it.
    (way, i) =>
      way &&
      !(
        bansOf(before).some((ban) => sameBan(ban, bans[i]!)) &&
        brokenBans(parsePolicy(before).policy, [bans[i]!], net)[0]
      ),
  );
  if (fresh >= 0)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: banText(
        bans[fresh]!,
        ways[fresh]!,
        policy,
        users,
        await getI18n(),
      ),
    });
  return atLeast(client.generation, "0.29")
    ? withTests(
        after,
        bans.filter((_, i) => !ways[i]),
        net,
      )
    : after;
}

function banText(
  { src, dst }: Ban,
  { from, to, rule }: Way,
  policy: Policy,
  users: HsUser[],
  i18n: I18n,
): string {
  const cause = listRules(policy).find((r) => r.id === rule);
  if (!cause) return i18n.t("errors.banOpen");
  const names = (selectors: string[], side: "src" | "dst") =>
    [...new Set(selectors)]
      .map((s) => selectorText(s, users, side, i18n))
      .join(", ");
  return i18n.t("errors.banBroken", {
    ban: `${names(src, "src")} → ${names(dst, "dst")}`,
    from: from.name,
    to,
    rule: `${names(cause.src, "src")} → ${names(
      cause.dst.map((d) => d.target),
      "dst",
    )}`,
  });
}

async function remember(
  before: string,
  after: string,
  actor: string,
  change: PolicyChange,
) {
  const last = await db.policyRevision.findFirst({
    orderBy: { createdAt: "desc" },
  });
  const known = last ? decrypt(last.after) : before;
  // Someone changed the rules without this interface, and nobody knows when.
  // Without an entry of its own, that change would seem to belong to the next.
  if (known !== before)
    await db.policyRevision.create({
      data: {
        actor: null,
        summary: JSON.stringify(comparePolicies(known, before)),
        before: encrypt(known),
        after: encrypt(before),
      },
    });
  await db.policyRevision.create({
    data: {
      actor,
      summary: JSON.stringify(change),
      before: encrypt(before),
      after: encrypt(after),
      // The two must not swap places.
      createdAt: new Date(Date.now() + 1),
    },
  });
}

/** Where the rules are stored. Those in a file cannot be changed here. */
export const policyMode = (
  known: HsPolicy["mode"],
  /** Up to 0.29, only config.yaml reveals it. */
  state: Awaited<ReturnType<typeof readState>>,
): HsPolicy["mode"] =>
  known !== "unknown"
    ? known
    : ((state.file?.values["policy.mode"]?.value as
        HsPolicy["mode"] | undefined) ?? "unknown");

/** Like `writePolicy`, and it appears in the list of all actions. */
export async function savePolicy(next: string, write: PolicyWrite) {
  const change = await writePolicy(next, write);
  if (change)
    await audit(write.actor, "policy.save", undefined, JSON.stringify(change));
  return change;
}

/** What a revision changed, and the state before it. */
export async function policyRevision(id: string) {
  const revision = await db.policyRevision.findUniqueOrThrow({ where: { id } });
  const [before, after] = [revision.before, revision.after].map(decrypt) as [
    string,
    string,
  ];
  return { patch: patchOf(before, after), before };
}
