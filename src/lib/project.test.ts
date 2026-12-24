import { expect, it } from "bun:test";
import { parse } from "yaml";

import { releaseUrl, REPO, reportUrl } from "./project";

it.each([
  ["0.3.0", "/releases/tag/v0.3.0"],
  ["0.4.0-beta.1", "/releases/tag/v0.4.0-beta.1"],
  ["nightly-88d8b2c-20261224-16:00", "/commits/88d8b2c"],
  ["custom", "/releases"],
])("%s leads to what is in it", (version, path) => {
  expect(releaseUrl(version)).toBe(REPO + path);
});

it("fills in fields that the bug report form has", async () => {
  const form = parse(
    await Bun.file(".github/ISSUE_TEMPLATE/bug_report.yml").text(),
  ) as { body: { id?: string }[] };
  const ids = form.body.map((field) => field.id);
  const { searchParams } = new URL(reportUrl("0.3.0", "0.29.9+a&b"));
  expect(Object.fromEntries(searchParams)).toEqual({
    template: "bug_report.yml",
    version: "0.3.0",
    headscale: "0.29.9+a&b",
  });
  expect(ids).toContain("version");
  expect(ids).toContain("headscale");
  expect(reportUrl("0.3.0")).not.toContain("headscale=");
});
