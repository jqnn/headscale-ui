import { daysUntil } from "~/lib/format";
import type { HsNode } from "~/lib/headscale-types";
import { exitPending, pendingSubnets } from "~/lib/nodes";

/** Something that needs a decision. The ID stays the same until it is made. */
export type Issue = { id: string } & (
  | { kind: "approve" | "exit"; node: HsNode }
  | { kind: "routes"; node: HsNode; routes: string[] }
  | { kind: "expiry"; node: HsNode; expiry: string }
  | { kind: "key"; expiry: string }
  | { kind: "warning"; message: string }
);

type Status =
  | { online: false }
  | {
      online: true;
      keyExpiry: string | null;
      health: { warnings: { code: string; message: string }[] };
    };

export function issuesOf(nodes: HsNode[], status: Status | undefined): Issue[] {
  const issues: Issue[] = [];
  for (const node of nodes) {
    // Whoever was locked out has been decided on, whatever it still offers.
    if (node.blocked) continue;
    if (!node.approved)
      issues.push({ id: `approve/${node.id}`, kind: "approve", node });
    const routes = pendingSubnets(node);
    if (routes.length)
      issues.push({
        id: `routes/${node.id}/${routes.join(",")}`,
        kind: "routes",
        node,
        routes,
      });
    if (exitPending(node))
      issues.push({ id: `exit/${node.id}`, kind: "exit", node });
    if (node.expiry && !node.tags.length && daysUntil(node.expiry) <= 14)
      issues.push({
        id: `expiry/${node.id}/${node.expiry}`,
        kind: "expiry",
        node,
        expiry: node.expiry,
      });
  }
  if (!status?.online) return issues;
  if (status.keyExpiry && daysUntil(status.keyExpiry) <= 21)
    issues.push({
      id: `key/${status.keyExpiry}`,
      kind: "key",
      expiry: status.keyExpiry,
    });
  for (const { code, message } of status.health.warnings)
    issues.push({ id: `health/${code}`, kind: "warning", message });
  return issues;
}
