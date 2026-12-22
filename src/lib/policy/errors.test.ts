import { expect, it } from "bun:test";

import { explainPolicyError } from "./errors";

it("erklärt bekannte Ablehnungen und kürzt den Rest", () => {
  expect(
    explainPolicyError(
      'setting policy: validating policy user references: multiple users found: token "mira@" found: [ 1: mira, 4: mira,  ]',
    ),
  ).toContain("„mira@“ passt auf mehrere Personen");
  expect(
    explainPolicyError(
      'setting policy: parsing policy: tag not found: "tag:server"',
    ),
  ).toBe("Der Tag „tag:server“ steht nicht unter tagOwners.");
  expect(
    explainPolicyError(
      'parsing policy: group not defined in policy: "group:familie"',
    ),
  ).toBe("Die Gruppe „group:familie“ steht nicht unter groups.");
  expect(
    explainPolicyError("setting policy: parsing policy: invalid port"),
  ).toBe("invalid port");
});
