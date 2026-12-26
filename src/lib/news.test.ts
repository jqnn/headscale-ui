import { describe, expect, it } from "bun:test";

import { node } from "~/test/node";
import { de } from "~/test/setup";
import { issuesOf } from "./attention";
import { inDays } from "./format";
import { newsOf, report, type News } from "./news";

const news = (id: string, over: Partial<News> = {}): News => ({
  id,
  kind: "approve",
  text: id,
  ...over,
});
const none = { sent: [], waiting: [] };

describe("newsOf", () => {
  const texts = (...nodes: Parameters<typeof issuesOf>[0]) =>
    issuesOf(nodes, undefined).map((issue) => newsOf(issue, de));

  it("says it in plain words, without any markup", () => {
    expect(
      texts(
        node("handy", { approved: false }),
        node("nas", { advertisedRoutes: ["10.0.0.0/24", "10.1.0.0/24"] }),
      ).map((n) => n.text),
    ).toEqual([
      "handy möchte ins Netz",
      "nas möchte die Netze 10.0.0.0/24 und 10.1.0.0/24 freigeben",
    ]);
  });

  it("tells twice about a sign-in: before and after it has expired", () => {
    // Exactly three days would be less than that a millisecond later.
    const expiry = inDays(3.5);
    const [before] = texts(node("1", { expiry }));
    const [after] = texts(node("1", { expiry, expired: true }));
    expect(before!.text).toBe("1 muss sich in 3 Tagen neu anmelden");
    expect(after!.text).toBe("Die Anmeldung von 1 ist abgelaufen");
    expect(before!.id).not.toBe(after!.id);
  });
});

describe("report", () => {
  it("tells everything once", () => {
    const first = report(none, [news("a")]);
    expect(first.waiting.map((n) => n.id)).toEqual(["a"]);
    const second = report({ ...first, waiting: [] }, [news("a"), news("b")]);
    expect(second.waiting.map((n) => n.id)).toEqual(["b"]);
    expect(second.sent).toEqual(["a", "b"]);
  });

  it("keeps trying, but not for what has been dealt with by then", () => {
    const failed = report(none, [news("a"), news("b", { once: true })]);
    const next = report(failed, []);
    expect(next.waiting.map((n) => n.id)).toEqual(["b"]);
    expect(next.sent).toEqual([]);
  });

  it("tells again if the same thing happens again", () => {
    const told = { sent: ["a"], waiting: [] };
    const gone = report(told, []);
    expect(report(gone, [news("a")]).waiting).toHaveLength(1);
  });

  it("forgets nothing while Headscale does not answer", () => {
    const told = { sent: ["a", "version/1"], waiting: [] };
    const down = report(told, [news("down")], (id) => id === "a");
    expect(down.sent).toEqual(["a", "down"]);
    expect(report(down, [news("a")]).waiting).toEqual([]);
  });
});
