import { afterAll, beforeEach, describe, expect, it, mock } from "bun:test";

import { withoutTests } from "~/lib/policy/bans";
import { parsePolicy } from "~/lib/policy/model";
import { emptyDatabase } from "~/test/database";
import { mockHeadscale } from "~/test/headscale";
import { node } from "~/test/node";

const { db, folder, remove } = await emptyDatabase();
afterAll(remove);

/** What Headscale has stored, with the tests that only it gets to see. */
let stored = "";
const users = ["mira", "ruth"].map((name, i) => ({
  id: String(i + 1),
  name,
  displayName: "",
  email: "",
  provider: "local" as const,
  providerId: "",
  avatar: null,
  created: "2026-12-01T10:00:00Z",
}));
const [mira, ruth] = users;
void mock.module("~/env", () => ({ env: { DATA_DIR: folder } }));
void mock.module("~/server/db", () => ({ db }));
void mockHeadscale({
  generation: "0.29",
  policy: () =>
    Promise.resolve({
      text: withoutTests(stored),
      mode: "database",
      updated: null,
    }),
  setPolicy: (text) => {
    stored = text;
    return Promise.resolve();
  },
  users: () => Promise.resolve(users),
  nodes: () =>
    Promise.resolve([
      node("nas", { tags: ["tag:nas"], addresses: ["100.64.0.1"] }),
      node("laptop", { owner: mira, addresses: ["100.64.0.2"] }),
      node("phone", { owner: ruth, addresses: ["100.64.0.3"] }),
    ]),
});
const { policyRevision, writePolicy } = await import("./policy");

const RULES = `{
  "tagOwners": { "tag:nas": [] },
  "acls": [
    { "action": "accept", "src": ["mira@"], "dst": ["*:*"] },
  ],
  "autoApprovers": { "exitNode": ["tag:nas"] }
}
`;
const BAN = '  // headscale-ui: never {"src":["ruth@"],"dst":["tag:nas"]}\n';
const banned = RULES.replace("{\n", `{\n${BAN}`);
const allow = (text: string, who: string, what: string) =>
  text.replace(
    '  "acls": [\n',
    `$&    { "action": "accept", "src": ["${who}"], "dst": ["${what}"] },\n`,
  );
const history = async () =>
  (await db.policyRevision.findMany({ orderBy: { createdAt: "asc" } })).map(
    ({ actor }) => actor,
  );
const messageOf = (work: Promise<unknown>) =>
  work.then(
    () => "worked",
    (error: Error) => error.message,
  );

beforeEach(async () => {
  stored = RULES;
  await db.policyRevision.deleteMany();
});

describe("writePolicy", () => {
  it("keeps the state before each change", async () => {
    const next = allow(RULES, "ruth@", "tag:nas:443");
    await writePolicy(next, { actor: "mira", previous: RULES });
    expect(stored).toBe(next);
    const [entry] = await db.policyRevision.findMany();
    expect(entry!.after).not.toContain("tag:nas");
    expect((await policyRevision(entry!.id)).before).toBe(RULES);
  });

  it("does not count a change made elsewhere as part of the next one", async () => {
    await writePolicy(allow(stored, "ruth@", "tag:nas:80"), { actor: "mira" });
    stored = allow(stored, "ruth@", "tag:nas:22");
    await writePolicy(allow(stored, "ruth@", "tag:nas:443"), { actor: "ruth" });
    expect(await history()).toEqual(["mira", null, "ruth"]);
  });

  it("does not take its own tests for a change made elsewhere", async () => {
    await writePolicy(banned, { actor: "mira" });
    expect(parsePolicy(stored).policy.tests).toHaveLength(1);
    await writePolicy(allow(banned, "ruth@", "mira@:443"), { actor: "mira" });
    // Someone copies all of it from the command line and pastes it here.
    await writePolicy(stored.replace("443", "8443"), { actor: "mira" });
    await writePolicy(RULES, { actor: "mira" });
    expect(await history()).toEqual(["mira", "mira", "mira", "mira"]);
    expect(stored).toBe(RULES);
  });

  it("refuses what is banned, and what is based on an old state", async () => {
    await writePolicy(banned, { actor: "mira" });
    const next = allow(banned, "ruth@", "tag:nas:443");
    expect(await messageOf(writePolicy(next, { actor: "mira" }))).toContain(
      "phone",
    );
    const late = writePolicy(allow(RULES, "ruth@", "mira@:22"), {
      actor: "ruth",
      previous: RULES,
    });
    expect(await messageOf(late)).not.toBe("worked");
    expect(withoutTests(stored)).toBe(banned);
    expect(await history()).toEqual(["mira"]);
  });
});
