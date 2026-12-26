import { afterAll, beforeEach, describe, expect, it, mock } from "bun:test";

import type { HsAuthKey, HsNode, HsUser } from "~/lib/headscale-types";
import type { HeadscaleClient } from "~/server/headscale";
import { emptyDatabase } from "~/test/database";
import { mockHeadscale } from "~/test/headscale";

const { db, folder, remove } = await emptyDatabase();
afterAll(remove);

const mira: HsUser = {
  id: "1",
  name: "mira",
  displayName: "",
  email: "",
  provider: "local",
  providerId: "",
  avatar: null,
  created: "2026-12-01T10:00:00Z",
};
let users: HsUser[];
let keys: Pick<HsAuthKey, "id" | "used">[];
let made = 0;
let nodes: HsNode[];
const client = {
  users: async () => users,
  nodes: async () => nodes,
  authKeys: async () => keys,
  createAuthKey: async () => {
    const id = String(++made);
    keys = [...keys, { id, used: false }];
    return { id, key: `secret-${id}` };
  },
  revokeAuthKey: async (id: string) => {
    keys = keys.filter((k) => k.id !== id);
  },
  registerNode: async (authId: string) => `phone-${authId}`,
};
void mock.module("~/env", () => ({ env: { DATA_DIR: folder } }));
void mock.module("~/server/db", () => ({ db }));
void mockHeadscale(client as unknown as Partial<HeadscaleClient>);
const invites = await import("./invites");

const arrive = (name: string, keyId: string) => {
  keys = keys.map((k) => (k.id === keyId ? { ...k, used: true } : k));
  nodes = [
    ...nodes,
    {
      name,
      owner: mira,
      tags: [] as string[],
      created: new Date(Date.now() + 1000).toISOString(),
    } as unknown as HsNode,
  ];
};
const invite = (devices: number, ms = 86_400_000) =>
  invites.createInvite({
    person: mira,
    devices,
    expiresAt: new Date(Date.now() + ms),
    actor: "ruth",
  });
const messageOf = (work: Promise<unknown>) =>
  work.then(
    () => "worked",
    (error: Error) => error.message,
  );

beforeEach(async () => {
  users = [mira];
  keys = [];
  made = 0;
  nodes = [];
  await db.invite.deleteMany();
  await db.auditEvent.deleteMany();
});

describe("An invitation", () => {
  it("only stores what the link cannot be made from again", async () => {
    const token = await invite(1);
    expect(token).toMatch(/^[0-9a-f]{32}$/);
    const [stored] = await db.invite.findMany();
    expect(JSON.stringify(stored)).not.toContain(token);
    expect(await invites.openInvite(token)).toEqual({
      name: "mira",
      devices: 1,
      left: 1,
    });
    expect(await invites.openInvite("0".repeat(32))).toBeNull();
  });

  it("gives the same browser the same key until the device is in", async () => {
    const token = await invite(2);
    const first = await invites.joinKey(token, "browser-a");
    expect(first.key).toBe("secret-1");
    expect(await invites.joinKey(token, "browser-a")).toEqual(first);
    expect(await invites.joinProgress(token, first.id)).toEqual({
      state: "waiting",
      device: null,
    });
    arrive("laptop", "1");
    expect(await invites.joinProgress(token, first.id)).toEqual({
      state: "joined",
      device: "laptop",
    });
    const second = await invites.joinKey(token, "browser-a");
    expect(second.key).toBe("secret-2");
    const uses = await db.inviteUse.findMany({ where: { id: first.id } });
    expect(uses[0]?.secret).toBeNull();
  });

  it("replaces a key nobody has used rather than running out of places", async () => {
    const token = await invite(1);
    const first = await invites.joinKey(token, "browser-a");
    const second = await invites.joinKey(token, "browser-b");
    expect(second.key).toBe("secret-2");
    expect(keys.map((k) => k.id)).toEqual(["2"]);
    expect((await invites.joinProgress(token, first.id)).state).toBe("gone");
  });

  it("ends when all places are taken, also if two come at once", async () => {
    const token = await invite(1);
    const both = await Promise.all([
      messageOf(invites.joinWaiting(token, "x")),
      messageOf(invites.joinWaiting(token, "y")),
    ]);
    expect(both).toEqual([
      "worked",
      "Diese Einladung galt für 1 Gerät. Lass dir eine neue schicken.",
    ]);
    expect(await messageOf(invites.joinKey(token, "browser-a"))).toStartWith(
      "Diese Einladung galt",
    );
    const [list] = await invites.listInvites();
    expect(list).toMatchObject({ joined: 1, devices: 1, names: ["phone-x"] });
  });

  it("takes back a key nobody has used when a phone takes the last place", async () => {
    const token = await invite(1);
    const laptop = await invites.joinKey(token, "browser-a");
    await invites.joinWaiting(token, "x");
    expect(keys).toEqual([]);
    expect((await invites.joinProgress(token, laptop.id)).state).toBe("gone");
    const [list] = await invites.listInvites();
    expect(list).toMatchObject({ joined: 1, devices: 1, names: ["phone-x"] });
  });

  it("keeps only as many unused keys as there are places after a phone", async () => {
    const token = await invite(2);
    const first = await invites.joinKey(token, "browser-a");
    const second = await invites.joinKey(token, "browser-b");
    await invites.joinWaiting(token, "x");
    expect(keys.map((k) => k.id)).toEqual(["2"]);
    expect((await invites.joinProgress(token, first.id)).state).toBe("gone");
    expect((await invites.joinProgress(token, second.id)).state).toBe(
      "waiting",
    );
  });

  it("is dead once it was revoked, together with keys nobody has used", async () => {
    const token = await invite(3);
    await invites.joinKey(token, "browser-a");
    const [listed] = await invites.listInvites();
    await invites.revokeInvite(listed!.id);
    expect(keys).toEqual([]);
    expect(await invites.openInvite(token)).toBeNull();
    expect(await messageOf(invites.joinKey(token, "browser-a"))).toBe(
      "Diese Einladung gilt nicht mehr",
    );
  });

  it("does not outlive its time or its person", async () => {
    const short = await invite(1, 20);
    const token = await invite(1);
    await Bun.sleep(25);
    expect(await invites.openInvite(short)).toBeNull();
    // Someone else who got the same number later is not the same person.
    users = [{ ...mira, created: "2026-12-20T10:00:00Z" }];
    expect(await invites.openInvite(token)).toBeNull();
  });

  it("notices devices even if nobody has the page open any more", async () => {
    const token = await invite(1, 50);
    await invites.joinKey(token, "browser-a");
    arrive("laptop", "1");
    await Bun.sleep(55);
    await invites.tidyInvites();
    const events = await db.auditEvent.findMany();
    expect(events).toMatchObject([
      {
        actor: "mira",
        action: "invite.join",
        target: "laptop",
        detail: "ruth",
      },
    ]);
    expect(await db.invite.count()).toBe(0);
  });
});

describe("The name of the device that came", () => {
  it("stays open if several came at once", async () => {
    const token = await invite(2);
    const { id } = await invites.joinKey(token, "browser-a");
    arrive("laptop", "1");
    arrive("phone", "elsewhere");
    expect(await invites.joinProgress(token, id)).toEqual({
      state: "joined",
      device: null,
    });
  });

  it("is not lost if Headscale lists it a moment later", async () => {
    const token = await invite(1);
    const { id } = await invites.joinKey(token, "browser-a");
    arrive("laptop", "1");
    const listed = nodes;
    nodes = [];
    setTimeout(() => (nodes = listed), 100);
    expect(await invites.joinProgress(token, id)).toEqual({
      state: "joined",
      device: "laptop",
    });
  });
});
