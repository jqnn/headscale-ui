import { readFileSync } from "node:fs";

import { de } from "~/test/setup";
import { describe, expect, it } from "bun:test";

import { OPTIONS, optionsFor } from "./catalog";
import {
  applyChanges,
  blockingProblems,
  HIDDEN,
  readValues,
  redact,
  restoreSecrets,
  unknownKeys,
  validate,
} from "./document";

const v29 = readFileSync("src/test/fixtures/config-0.29.yaml", "utf8");
const v30 = readFileSync("src/test/fixtures/config-0.30.yaml", "utf8");

/** Zeilen, die sich unterscheiden. */
const changed = (a: string, b: string) => {
  const [left, right] = [a.split("\n"), b.split("\n")];
  return {
    removed: left.filter((l) => !right.includes(l)),
    added: right.filter((l) => !left.includes(l)),
  };
};

describe("Katalog", () => {
  it("hat eindeutige Schlüssel", () => {
    expect(new Set(OPTIONS.map((o) => o.key)).size).toBe(OPTIONS.length);
  });
  it("kennt jede Einstellung, die Headscale 0.30 ausgibt", () => {
    // Der Abschnitt cli gehört zum Kommandozeilenprogramm, nicht zum Server.
    expect(
      unknownKeys(v30, "0.30").filter((k) => !k.startsWith("cli.")),
    ).toEqual([]);
  });
  it("kennt jede Einstellung aus dem Beispiel von 0.29", () => {
    expect(unknownKeys(v29, "0.29")).toEqual([]);
  });
  it("nennt für 0.30 nur Pfade, die es dort gibt", () => {
    const values = readValues(v30, "0.30");
    const missing = optionsFor("0.30").filter((o) => !values[o.key]?.set);
    expect(missing.map((o) => o.key)).toEqual([]);
  });
});

describe("readValues", () => {
  it("liest umbenannte und umgedrehte Einstellungen", () => {
    const values = readValues(
      "disable_check_updates: true\noidc:\n  allowed_users: [a@b.de]\n",
      "0.29",
    );
    expect(values.check_updates).toEqual({ value: false, set: true });
    expect(values["oidc.allowed_emails"]).toEqual({
      value: ["a@b.de"],
      set: true,
    });
  });
  it("nimmt die Voreinstellung der jeweiligen Version", () => {
    expect(
      readValues("", "0.29")["node.ephemeral.inactivity_timeout"]?.value,
    ).toBe("120s");
    expect(
      readValues("", "0.30")["node.ephemeral.inactivity_timeout"]?.value,
    ).toBe("30m");
  });
  it("gibt Geheimnisse nie heraus", () => {
    const values = readValues(
      "oidc:\n  client_secret: streng-geheim\n",
      "0.29",
    );
    expect(values["oidc.client_secret"]).toEqual({ value: HIDDEN, set: true });
  });
});

describe("applyChanges", () => {
  it("ändert nur die betroffene Zeile und behält alle Kommentare", () => {
    const next = applyChanges(v29, "0.29", { "log.level": "debug" });
    expect(changed(v29, next)).toEqual({
      removed: ["  level: info"],
      added: ["  level: debug"],
    });
  });
  it("lässt die Datei ohne Änderungen unberührt", () => {
    expect(applyChanges(v29, "0.29", {})).toBe(v29);
  });
  it("legt fehlende Abschnitte an", () => {
    const next = applyChanges(v29, "0.29", {
      "oidc.issuer": "https://id.example.com",
      "oidc.allowed_emails": ["a@example.com"],
      "oidc.pkce.enabled": true,
    });
    expect(changed(v29, next).removed).toEqual([]);
    const values = readValues(next, "0.29");
    expect(values["oidc.issuer"]?.value).toBe("https://id.example.com");
    expect(next).toContain("allowed_users:");
    expect(values["oidc.pkce.enabled"]?.value).toBe(true);
  });
  it("trennt Beispiele nicht von ihrem Eintrag", () => {
    const text = "dns:\n  extra_records: []\n  # - name: a\n\nlog: {}\n";
    expect(
      applyChanges(text, "0.30", { "dns.certificates.enabled": true }),
    ).toBe(
      "dns:\n  extra_records: []\n  # - name: a\n  certificates:\n    enabled: true\n\nlog: {}\n",
    );
  });
  it("ändert Listen und Abschnitte, ohne Nachbarn anzufassen", () => {
    const next = applyChanges(v29, "0.29", {
      "dns.nameservers.global": ["9.9.9.9"],
      "dns.nameservers.split": { "firma.example": ["10.0.0.53"] },
      "dns.extra_records": [
        { name: "a.heim.internal", type: "A", value: "10.0.0.1" },
      ],
    });
    const diff = changed(v29, next);
    expect(
      diff.removed
        .filter((l) => !l.trim().startsWith("#"))
        .map((l) => l.trim()),
    ).toEqual([
      "- 1.1.1.1",
      "- 1.0.0.1",
      "- 2606:4700:4700::1111",
      "- 2606:4700:4700::1001",
      "split: {}",
      "extra_records: []",
    ]);
    expect(diff.removed.filter((l) => l.trim().startsWith("#"))).toEqual([]);
    expect(validate(next, "0.29", de)).toEqual([]);
  });
  it("kommt mit Abschnitten in geschweiften Klammern zurecht", () => {
    const next = applyChanges(
      "noise: { private_key_path: /a }\nlog: {}\n",
      "0.30",
      {
        "noise.private_key_path": "/b",
        "log.level": "debug",
      },
    );
    expect(next).toBe(
      "noise: { private_key_path: /b }\nlog:\n  level: debug\n",
    );
  });
  it("kommt mit leerem Abschnitt und fehlendem Zeilenende zurecht", () => {
    expect(
      applyChanges("server_url: http://x\noidc:", "0.30", {
        "oidc.client_id": "ui",
      }),
    ).toBe("server_url: http://x\noidc:\n  client_id: ui\n");
  });
  it("schreibt auch eine Konfiguration im JSON-Format", () => {
    const next = applyChanges('{"log": {"level": "info"}}', "0.30", {
      "log.format": "json",
    });
    expect(readValues(next, "0.30")["log.format"]).toEqual({
      value: "json",
      set: true,
    });
  });
  it("entfernt Werte und leere Abschnitte", () => {
    const next = applyChanges(
      "server_url: http://x\noidc:\n  pkce:\n    enabled: true\n",
      "0.30",
      {
        "oidc.pkce.enabled": null,
      },
    );
    expect(next).toBe("server_url: http://x\n");
  });
  it("entfernt den ganzen Abschnitt oidc", () => {
    const next = applyChanges(
      "oidc:\n  issuer: a\n  expiry: 180d\nlog:\n  level: info\n",
      "0.29",
      { oidc: null },
    );
    expect(next).toBe("log:\n  level: info\n");
  });
  it("dreht umgedrehte Werte beim Schreiben zurück", () => {
    expect(
      applyChanges("disable_check_updates: false\n", "0.29", {
        check_updates: false,
      }),
    ).toBe("disable_check_updates: true\n");
  });
  it("füllt leere Klammern lesbar", () => {
    const next = applyChanges("dns:\n  nameservers:\n    split: {}\n", "0.30", {
      "dns.nameservers.split": { "firma.example": ["10.0.0.53"] },
    });
    expect(next).toBe(
      "dns:\n  nameservers:\n    split:\n      firma.example:\n        - 10.0.0.53\n",
    );
  });
  it("schreibt Rechte als Text, nicht als Zahl", () => {
    expect(applyChanges("", "0.30", { unix_socket_permission: "0700" })).toBe(
      'unix_socket_permission: "0700"\n',
    );
  });
  it("behält ein unverändertes Geheimnis", () => {
    const text = "oidc:\n  client_secret: geheim\n";
    expect(applyChanges(text, "0.30", { "oidc.client_secret": HIDDEN })).toBe(
      text,
    );
  });
  it("lehnt unbekannte Einstellungen ab", () => {
    expect(() =>
      applyChanges("", "0.29", { "dns.certificates.enabled": true }),
    ).toThrow();
  });
});

describe("Geheimnisse in der Textansicht", () => {
  const text =
    'oidc:\n  client_secret: "geheim" # nicht zeigen\ndns:\n  challenge:\n    provider:\n      name: hetzner\n      api_token: abc\n';
  it("werden verdeckt und beim Speichern wieder eingesetzt", () => {
    const hidden = redact(text);
    expect(hidden).not.toContain('geheim"');
    expect(hidden).not.toContain("abc");
    expect(hidden).toContain("name: hetzner");
    expect(
      readValues(restoreSecrets(hidden, text), "0.30")["oidc.client_secret"]
        ?.set,
    ).toBe(true);
    expect(restoreSecrets(hidden, text)).toContain("geheim");
    expect(restoreSecrets(hidden, text)).toContain("api_token: abc");
  });
  it("lassen sich im Text ersetzen", () => {
    const edited = redact(text).replace(HIDDEN, "neu");
    expect(restoreSecrets(edited, text)).toContain('client_secret: "neu"');
  });
});

describe("validate", () => {
  const errors = (text: string, generation: "0.29" | "0.30" = "0.30") =>
    validate(text, generation, de).map((e) => e.key);
  const base = "server_url: https://hs.example.com\n";

  it("akzeptiert die Beispiele beider Versionen", () => {
    // Das 0.30-Beispiel lässt server_url leer, die ist Pflicht.
    expect(errors(v29, "0.29")).toEqual([]);
    expect(errors(v30, "0.30")).toEqual(["server_url"]);
  });
  it("prüft einzelne Werte", () => {
    expect(errors(base + "prefixes:\n  v4: 100.64.0.0\n")).toEqual([
      "prefixes.v4",
    ]);
    expect(errors(base + "prefixes:\n  v4: 10.0.0.0/8\n")).toEqual([
      "prefixes.v4",
    ]);
    expect(errors(base + "node:\n  expiry: bald\n")).toEqual(["node.expiry"]);
    expect(
      errors(base + "dns:\n  nameservers:\n    global: [quad9]\n"),
    ).toEqual(["dns.nameservers.global"]);
  });
  it("prüft Zusammenhänge", () => {
    expect(errors(base + "dns:\n  base_domain: example.com\n")).toEqual([
      "dns.base_domain",
    ]);
    expect(
      errors("server_url: http://x\nderp:\n  server:\n    enabled: true\n"),
    ).toContain("derp.server.enabled");
    expect(errors(base + "oidc:\n  issuer: https://id.example.com\n")).toEqual([
      "oidc.client_id",
      "oidc.client_secret",
    ]);
    expect(
      errors(
        base +
          "dns:\n  extra_records: [{name: a.b, type: A, value: 1.2.3.4}]\n  extra_records_path: /x.json\n",
      ),
    ).toEqual(["dns.extra_records_path"]);
    expect(
      errors(
        "server_url: http://x\nprefixes:\n  v4: 100.64.0.0/10\ndns:\n  magic_dns: true\n  override_local_dns: true\n  base_domain: a.b\n",
        "0.29",
      ),
    ).toEqual(["dns.nameservers.global"]);
  });
  it("meldet kaputtes YAML mit Zeile", () => {
    expect(validate("a: [1\nb: 2", "0.30", de)[0]?.message).toMatch(/Zeile/);
  });
});

describe("blockingProblems", () => {
  const oidc =
    "server_url: https://hs.example.com\noidc:\n  issuer: https://id.example.com\n  client_id: hs\n";
  it("lässt durch, was schon vorher fehlte und aus der Umgebung kommt", () => {
    const after = applyChanges(oidc, "0.30", { "log.level": "debug" });
    expect(blockingProblems(oidc, after, "0.30", de)).toEqual([]);
  });
  it("hält neue Lücken und falsche Werte auf", () => {
    const empty = "server_url: https://hs.example.com\n";
    expect(blockingProblems(empty, oidc, "0.30", de)).toEqual([
      { key: "oidc.client_secret", message: "Das Client-Secret fehlt." },
    ]);
    const wrong = "server_url: https://hs.example.com\nlog:\n  level: laut\n";
    expect(
      blockingProblems(wrong, wrong + "check_updates: true\n", "0.30", de),
    ).toHaveLength(1);
  });
});

describe("DNS-Anbieter", () => {
  const text =
    "server_url: https://hs.example.com\ndns:\n  challenge:\n    provider:\n      name: rfc2136\n      server: ns1:53\n      key: geheim\n      neu: unbekannt\n";
  it("verdeckt alles außer bekannten, harmlosen Angaben", () => {
    expect(readValues(text, "0.30")["dns.challenge.provider"]?.value).toEqual({
      name: "rfc2136",
      server: "ns1:53",
      key: HIDDEN,
      neu: HIDDEN,
    });
  });
  it("behält verdeckte Angaben beim Ändern der übrigen", () => {
    const next = applyChanges(text, "0.30", {
      "dns.challenge.provider": {
        name: "rfc2136",
        server: "ns2:53",
        key: HIDDEN,
      },
    });
    expect(next).toContain("server: ns2:53");
    expect(next).toContain("key: geheim");
  });
  it("nennt die fehlende Angabe", () => {
    expect(validate(text, "0.30", de)).toEqual([
      {
        key: "dns.challenge.provider",
        message: "Die Angabe „Name des TSIG-Schlüssels“ fehlt.",
      },
    ]);
  });
});
