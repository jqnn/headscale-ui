import { describe, expect, it } from "bun:test";
import {
  parse,
  TYPE,
  type MessageFormatElement,
} from "@formatjs/icu-messageformat-parser";

import { auditText, summaryText, writeSummary } from "~/lib/audit-text";
import { OPTIONS } from "~/lib/config/catalog";
import { optionText } from "~/lib/config/text";
import { de, en, i18nFor } from "~/test/setup";
import { LOCALES, pickLocale } from "./config";
import { MESSAGES } from "./messages";

const locales = [...LOCALES];

const flatten = (node: object, path = ""): [string, string][] =>
  Object.entries(node).flatMap(([key, value]: [string, unknown]) =>
    typeof value === "string"
      ? [[path + key, value]]
      : flatten(value as object, `${path}${key}.`),
  );

/** Names of the placeholders and markup tags in a text. */
const names = (nodes: MessageFormatElement[]): string[] =>
  nodes.flatMap((n) => {
    if (n.type === TYPE.literal || n.type === TYPE.pound) return [];
    if (n.type === TYPE.tag) return [n.value, ...names(n.children)];
    if (n.type === TYPE.select || n.type === TYPE.plural)
      return [
        n.value,
        ...Object.values(n.options).flatMap((o) => names(o.value)),
      ];
    return [n.value];
  });

const literals = (nodes: MessageFormatElement[]): string[] =>
  nodes.flatMap((n) => {
    if (n.type === TYPE.literal) return [n.value];
    if (n.type === TYPE.tag) return literals(n.children);
    if (n.type === TYPE.select || n.type === TYPE.plural)
      return Object.values(n.options).flatMap((o) => literals(o.value));
    return [];
  });

describe("Messages", () => {
  const source = new Map(flatten(MESSAGES.de));

  it.each(locales)("%s hat dieselben Schlüssel, keiner ist leer", (locale) => {
    const texts = flatten(MESSAGES[locale]);
    expect(texts.map(([key]) => key).sort()).toEqual([...source.keys()].sort());
    expect(texts.filter(([, text]) => !text.trim())).toEqual([]);
  });

  it.each(locales)("%s verlangt keine unbekannten Platzhalter", (locale) => {
    const unknown = flatten(MESSAGES[locale]).filter(([key, text]) => {
      const known = names(parse(source.get(key)!));
      return names(parse(text)).some((name) => !known.includes(name));
    });
    expect(unknown).toEqual([]);
  });

  // ICU only replaces "#" directly inside a plural, not in a select within it.
  it.each(locales)("%s hat kein # ohne Wirkung", (locale) => {
    const idle = flatten(MESSAGES[locale]).filter(([, text]) =>
      literals(parse(text)).some((literal) => literal.includes("#")),
    );
    expect(idle).toEqual([]);
  });

  it.each(locales)("%s beschriftet jede Einstellung", (locale) => {
    const i18n = i18nFor(locale);
    for (const option of OPTIONS)
      expect(optionText(option, i18n).label).not.toBe(option.key);
  });
});

it("counts devices in the heading", () => {
  const headline = (total: number, online: number) =>
    en.t("devices.headline", {
      total,
      online,
      state: total === online ? "all" : "some",
    });
  expect(headline(0, 0)).toBe("Devices");
  expect(headline(1, 1)).toBe("Your device is online");
  expect(headline(1, 0)).toBe("Your device is offline");
  expect(headline(3, 3)).toBe("All 3 devices are online");
  expect(headline(3, 1)).toBe("1 of 3 devices is online");
});

describe("pickLocale", () => {
  it.each([
    ["de-DE,de;q=0.9,en;q=0.8", "de"],
    ["fr-FR,en;q=0.5,de;q=0.9", "de"],
    ["de;q=0,en", "en"],
    ["fr", "en"],
    [null, "en"],
    ["", "en"],
  ] as const)("%p ergibt %p", (accepted, expected) => {
    expect(pickLocale(accepted)).toBe(expected);
  });
});

describe("History", () => {
  const event = (action: string, target: string, detail: string) => ({
    action,
    target,
    detail,
  });

  it("shows changes in the reader's language", () => {
    const stored = writeSummary({ upgraded: true, changes: ["log.level"] });
    expect(summaryText(stored, de)).toStartWith("Auf Headscale 0.30");
    expect(summaryText(stored, en)).toStartWith("Converted to Headscale 0.30");
    const restored = writeSummary({ restored: stored });
    expect(summaryText(restored, en)).toBe(
      `Restored the version before “${summaryText(stored, en)}”`,
    );
  });

  it("understands entries from before the translation", () => {
    expect(summaryText("config.yaml von Hand bearbeitet", en)).toBe(
      "config.yaml von Hand bearbeitet",
    );
    expect(auditText(event("node.expiry", "nas", "nie"), en)).toBe(
      "turned off the expiry of nas",
    );
    expect(auditText(event("node.routes", "nas", "keine"), en)).toBe(
      "changed what nas may share: nothing",
    );
    expect(auditText(event("key.revoke", "API-Schlüssel", ""), en)).toBe(
      "revoked a key: API key",
    );
    expect(auditText(event("dns.records", "", "3 Einträge"), en)).toBe(
      "changed the custom names (3 entries)",
    );
    expect(auditText(event("sso.save", "", "an"), en)).toBe(
      auditText(event("sso.save", "", "on"), en),
    );
  });
});
