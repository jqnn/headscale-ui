import "server-only";

import type { HsNode } from "~/lib/headscale-types";
import { db } from "~/server/db";

/**
 * Headscale only knows devices with and without approval. Whoever was locked
 * out must not look like someone new who is waiting at the door.
 */
export async function withBlocked(nodes: HsNode[]): Promise<HsNode[]> {
  if (nodes.every((n) => n.approved)) return nodes;
  const since = new Map(
    (await db.blockedDevice.findMany()).map((b) => [b.machineKey, b.createdAt]),
  );
  if (!since.size) return nodes;
  return nodes.map((n) => {
    const at = n.approved ? undefined : since.get(n.machineKey);
    // It keeps talking to Headscale, but nobody in the network reaches it.
    return at ? { ...n, blocked: at.toISOString(), online: false } : n;
  });
}

export async function rememberBlocked(node: HsNode, actor: string) {
  const entry = { name: node.name, actor, createdAt: new Date() };
  await db.blockedDevice.upsert({
    where: { machineKey: node.machineKey },
    create: { machineKey: node.machineKey, ...entry },
    update: entry,
  });
}

/** Whether the device was locked out until now. */
export const forgetBlocked = async (machineKey: string) =>
  (await db.blockedDevice.deleteMany({ where: { machineKey } })).count > 0;
