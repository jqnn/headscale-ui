import { readFileSync } from "node:fs";

import { de } from "~/test/setup";
import { describe, expect, it } from "bun:test";
import { parse } from "yaml";

import { readValues, unknownKeys, validate } from "./document";
import { needsUpgrade, upgrade } from "./upgrade";

const v29 = readFileSync("src/test/fixtures/config-0.29.yaml", "utf8");
const v30 = readFileSync("src/test/fixtures/config-0.30.yaml", "utf8");

/** Alles, was die Umstellung sonst ergänzen würde. */
const REST = `node:
  ephemeral:
    inactivity_timeout: 30m
derp:
  urls: []
  refresh_interval: 0
`;
const run = (text: string) => parse(upgrade(text).text) as unknown;

describe("needsUpgrade", () => {
  it("erkennt alte Dateien und lässt neue in Ruhe", () => {
    expect(needsUpgrade(v29)).toBe(true);
    expect(needsUpgrade(v30)).toBe(false);
    expect(needsUpgrade(upgrade(v29).text)).toBe(false);
    expect(needsUpgrade("a: [")).toBe(false);
  });
});

describe("upgrade", () => {
  it("macht aus dem Beispiel von 0.29 eine Datei, die 0.30 kennt", () => {
    const { text, ignored } = upgrade(v29);
    expect(unknownKeys(text, "0.30")).toEqual([]);
    expect(validate(text, "0.30", de)).toEqual(validate(v29, "0.29", de));
    expect(ignored).toEqual([]);
  });
  it("behält jeden Wert und jeden Kommentar", () => {
    const { text } = upgrade(v29);
    const [before, after] = [readValues(v29, "0.29"), readValues(text, "0.30")];
    for (const [key, entry] of Object.entries(before))
      if (key in after && entry.set)
        expect([key, after[key]!.value]).toEqual([key, entry.value]);
    const comments = (t: string) =>
      t.split("\n").filter((l) => l.trim().startsWith("#"));
    expect(comments(text)).toEqual(comments(v29));
  });
  it("kehrt die Versionsprüfung um", () => {
    expect(run(`disable_check_updates: true # Ruhe\n${REST}`)).toMatchObject({
      check_updates: false,
    });
  });
  it("schaltet das Neuladen der Relays nur ein, wenn es vorher an war", () => {
    const derp = (lines: string) =>
      (run(`derp:\n  urls: []\n${lines}`) as { derp: unknown }).derp;
    expect(
      derp("  auto_update_enabled: true\n  update_frequency: 6h\n"),
    ).toEqual({ urls: [], refresh_interval: "6h" });
    expect(
      derp("  auto_update_enabled: false\n  update_frequency: 6h\n"),
    ).toEqual({ urls: [], refresh_interval: 0 });
  });
  it("verweist auf die Datei mit dem Client-Secret", () => {
    const { text } = upgrade(
      `oidc:\n  client_secret_path: /run/secret # von systemd\n  allowed_users: [a@b.de]\n${REST}`,
    );
    expect(text).toContain("client_secret: file:/run/secret # von systemd");
    expect(text).toContain("allowed_emails: [a@b.de]");
    expect(readValues(text, "0.30")["oidc.client_secret"]?.value).toBe(
      "file:/run/secret",
    );
  });
  it("sammelt die Zertifikate unter tls", () => {
    expect(
      run(
        `tls_letsencrypt_hostname: hs.example.com\nacme_email: a@b.de\ntls_cert_path: ""\n${REST}`,
      ),
    ).toMatchObject({
      tls: {
        acme: {
          hostname: "hs.example.com",
          email: "a@b.de",
          cache_dir: "/var/www/.cache",
        },
      },
    });
  });
  it("hält fest, was 0.30 anders voreinstellt", () => {
    expect(
      run("grpc_listen_addr: :50443\nprefixes:\n  v4: 100.64.0.0/10\n"),
    ).toEqual({
      prefixes: { v4: "100.64.0.0/10", v6: "" },
      node: { ephemeral: { inactivity_timeout: "120s" } },
      derp: { urls: [], refresh_interval: 0 },
    });
  });
  it("entfernt, was nie gewirkt hat, und nennt es", () => {
    const { text, ignored } = upgrade(
      `sever_url: x\nunix_socket_permission: 0770\n${REST}`,
    );
    expect(ignored).toEqual(["sever_url"]);
    expect(parse(text)).not.toHaveProperty("sever_url");
    expect(text).toContain('unix_socket_permission: "0770"');
  });
  it("rührt schon umgestellte Einträge nicht an", () => {
    const text = `check_updates: true\ndisable_check_updates: true\ntls:\n  cert_path: /neu\ntls_cert_path: /alt\ntls_key_path: /k\ncli:\n  timeout: 5s\n${REST}`;
    expect(run(text)).toMatchObject({
      check_updates: true,
      tls: { cert_path: "/neu", key_path: "/k" },
      cli: { timeout: "5s" },
    });
  });
});
