import { describe, expect, it } from "bun:test";

import { node } from "~/test/node";
import { issuesOf } from "./attention";
import { inDays } from "./format";

const online = (keyExpiry: string | null = null) => ({
  online: true as const,
  keyExpiry,
  health: { warnings: [] },
});

describe("issuesOf", () => {
  it("finds nothing if there is nothing to decide", () => {
    expect(issuesOf([node("1", { expiry: inDays(90) })], online())).toEqual([]);
  });

  it("finds devices and routes that are waiting", () => {
    const issues = issuesOf(
      [
        node("1", { approved: false }),
        node("2", { advertisedRoutes: ["10.0.0.0/24"] }),
        node("3", { advertisedRoutes: ["0.0.0.0/0", "::/0"] }),
      ],
      online(),
    );
    expect(issues.map((i) => i.id)).toEqual([
      "approve/1",
      "routes/2/10.0.0.0/24",
      "exit/3",
    ]);
  });

  it("asks nothing more about a device that was locked out", () => {
    const blocked = node("1", {
      approved: false,
      blocked: "2026-12-01T10:00:00Z",
      advertisedRoutes: ["10.0.0.0/24"],
      expiry: inDays(1),
    });
    expect(issuesOf([blocked], online())).toEqual([]);
  });

  it("warns before a device or the key expires, but not about tags", () => {
    const soon = inDays(3);
    const nodes = [
      node("1", { expiry: soon }),
      node("2", { expiry: soon, tags: ["tag:server"] }),
    ];
    expect(issuesOf(nodes, online(soon)).map((i) => i.kind)).toEqual([
      "expiry",
      "key",
    ]);
  });

  it("still lists devices if the state of Headscale is unknown", () => {
    const waiting = [node("1", { approved: false })];
    expect(issuesOf(waiting, undefined)).toHaveLength(1);
    expect(issuesOf(waiting, { online: false })).toHaveLength(1);
  });
});
