import { expect, it } from "bun:test";

import { de, en } from "~/test/setup";
import { explainPolicyError } from "./errors";

it("explains known rejections and shortens the rest", () => {
  expect(
    explainPolicyError(
      'setting policy: validating policy user references: multiple users found: token "mira@" found: [ 1: mira, 4: mira,  ]',
      de,
    ),
  ).toContain("„mira@“ passt auf mehrere Personen");
  expect(
    explainPolicyError(
      'setting policy: parsing policy: tag not found: "tag:server"',
      de,
    ),
  ).toBe("Der Tag „tag:server“ steht nicht unter tagOwners.");
  expect(
    explainPolicyError(
      'parsing policy: group not defined in policy: "group:familie"',
      de,
    ),
  ).toBe("Die Gruppe „group:familie“ steht nicht unter groups.");
  // This is how 0.30 puts it.
  expect(explainPolicyError('unknown tag "tag:server"', de)).toBe(
    "Der Tag „tag:server“ steht nicht unter tagOwners.",
  );
  expect(
    explainPolicyError("setting policy: parsing policy: invalid port", de),
  ).toBe("invalid port");
});

it("says which test in the rules fails", () => {
  const failed = (line: string) =>
    explainPolicyError(`setting policy: test(s) failed:\n${line}`, en);
  expect(failed("100.64.0.3 -> tag:nas:22: expected DENIED, got ALLOWED")).toBe(
    "Headscale refuses this: 100.64.0.3 would reach tag:nas:22, although that is banned.",
  );
  expect(failed("mira@ -> tag:nas:443: expected ALLOWED, got DENIED")).toBe(
    "Headscale refuses this: mira@ would no longer reach tag:nas:443, but a test in your rules requires it.",
  );
});
