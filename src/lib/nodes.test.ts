import { describe, expect, it } from "bun:test";

import { barePrefix, isOurs } from "./api-key";
import { node } from "~/test/node";
import { de } from "~/test/setup";
import type { HsNode } from "./headscale-types";
import {
  distinguish,
  filterNodes,
  goodNews,
  type NodeFilter,
  personName,
  sortNodes,
} from "./nodes";

describe("distinguish", () => {
  const user = (id: string, name: string, displayName = "", email = "") => ({
    id,
    name,
    displayName,
    email,
  });
  it("distinguishes people with the same name, leaves others untouched", () => {
    const users = [
      user("1", "mira"),
      user("2", "mira", "", "mira@heim.test"),
      user("3", "theo", "Theo"),
      user("4", "t2", "Theo"),
      user("5", "ruth", "Ruth", "ruth@heim.test"),
    ];
    expect(distinguish(users).map(personName)).toEqual([
      "mira",
      "mira (mira@heim.test)",
      "Theo (theo)",
      "Theo (t2)",
      "Ruth",
    ]);
  });
});

describe("API keys", () => {
  it("resolves the 0.29 mask and keeps hyphens in the prefix", () => {
    expect(barePrefix("hskey-api-M7Ed_ZxPcaI2-***")).toBe("M7Ed_ZxPcaI2");
    expect(barePrefix("hskey-api-M7Ed_ZxPcaI--***")).toBe("M7Ed_ZxPcaI-");
    expect(barePrefix("M7Ed_ZxPcaI2")).toBe("M7Ed_ZxPcaI2");
  });
  it("recognizes its own key", () => {
    const key = "hskey-api-M7Ed_ZxPcaI2-geheim";
    expect(isOurs("hskey-api-M7Ed_ZxPcaI2-***", key)).toBe(true);
    expect(isOurs("hskey-api-ZyiphX7xSrzK-***", key)).toBe(false);
    expect(isOurs("", key)).toBe(false);
    expect(isOurs("hskey-api-M7Ed_ZxPcaI2-***", undefined)).toBe(false);
  });
});

const names = (nodes: HsNode[]) => nodes.map((n) => n.name).join(" ");

describe("filterNodes", () => {
  const mira = { id: "1", name: "mira", displayName: "" };
  const nodes = [
    node("laptop", { owner: mira, online: true }),
    node("nas", {
      owner: mira,
      tags: ["tag:server"],
      advertisedRoutes: ["10.0.0.0/24"],
    }),
    node("tor", {
      tags: ["tag:server", "tag:tor"],
      online: true,
      advertisedRoutes: ["0.0.0.0/0", "::/0", "10.1.0.0/24"],
      enabledRoutes: ["0.0.0.0/0", "::/0", "10.1.0.0/24"],
    }),
    node("neu", { approved: false, expired: true, updateAvailable: true }),
  ];
  const find = (filter: NodeFilter) => names(filterNodes(nodes, filter));

  it("combines all chosen filters", () => {
    expect(find({})).toBe("laptop nas tor neu");
    expect(find({ person: "1" })).toBe("laptop");
    expect(find({ tag: "tag:server" })).toBe("nas tor");
    expect(find({ tag: "tag:server", status: "online" })).toBe("tor");
    expect(find({ status: "offline" })).toBe("nas neu");
    expect(find({ status: "pending" })).toBe("neu");
    expect(find({ status: "expired" })).toBe("neu");
    expect(find({ status: "update" })).toBe("neu");
  });
  it("distinguishes exit nodes, subnets and open requests", () => {
    expect(find({ routes: "exit" })).toBe("tor");
    expect(find({ routes: "subnet" })).toBe("tor");
    expect(find({ routes: "waiting" })).toBe("nas");
  });
  it("ignores unknown values from the address bar", () => {
    expect(find({ status: "x", routes: "y" })).toBe("laptop nas tor neu");
  });
  it("does not count a blocked device as waiting for approval", () => {
    const list = [
      node("lost", { approved: false, blocked: "2026-12-01T10:00:00Z" }),
      node("neu", { approved: false }),
    ];
    expect(names(filterNodes(list, { status: "blocked" }))).toBe("lost");
    expect(names(filterNodes(list, { status: "pending" }))).toBe("neu");
  });
  it("finds devices that nobody has seen for 90 days", () => {
    const ago = (days: number) =>
      new Date(Date.now() - days * 86_400_000).toISOString();
    const list = [
      node("old", { lastSeen: ago(91) }),
      node("recent", { lastSeen: ago(89) }),
      node("running", { lastSeen: ago(200), online: true }),
      node("never-old", { created: ago(120) }),
      node("never-new", { created: ago(1) }),
    ];
    expect(names(filterNodes(list, { status: "unused" }))).toBe(
      "old never-old",
    );
  });
});

describe("sortNodes", () => {
  const nodes = [
    node("c", {
      addresses: ["100.64.0.10"],
      clientVersion: "1.100.0",
      lastSeen: "2026-12-03T10:00:00Z",
    }),
    node("b", {
      addresses: ["100.64.0.9"],
      clientVersion: "1.98.1",
      online: true,
    }),
    node("a", { addresses: ["fd7a::1"], lastSeen: "2026-12-01T10:00:00Z" }),
    node("d", { addresses: ["100.64.0.2"], online: true }),
  ];
  const by = (sort: Parameters<typeof sortNodes>[1]) =>
    names(sortNodes(nodes, sort, de));

  it("compares numbers as numbers", () => {
    expect(by("name")).toBe("a b c d");
    expect(by("ip")).toBe("d b c a");
    expect(by("version")).toBe("b c a d");
  });
  it("shows who is online first, then those seen most recently", () => {
    expect(by("seen")).toBe("b d c a");
  });
});

describe("goodNews", () => {
  it("praises only when a single filter for something bad is empty", () => {
    const nodes = [node("pi", { clientVersion: "1.90.0" })];
    expect(goodNews({ status: "offline" }, nodes)).toBe("offline");
    expect(goodNews({ routes: "waiting" }, nodes)).toBe("waiting");
    expect(goodNews({ status: "blocked" }, nodes)).toBe("blocked");
    expect(goodNews({ status: "unused" }, nodes)).toBe("unused");
    expect(goodNews({ status: "online" }, nodes)).toBeNull();
    expect(goodNews({ status: "offline", person: "1" }, nodes)).toBeNull();
    expect(goodNews({}, nodes)).toBeNull();
  });

  it("does not claim that everything is up to date if nobody knows", () => {
    expect(goodNews({ status: "update" }, [node("pi")])).toBeNull();
    expect(
      goodNews({ status: "update" }, [node("pi", { clientVersion: "1.90.0" })]),
    ).toBe("update");
  });
});
