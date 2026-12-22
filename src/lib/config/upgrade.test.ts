import { readFileSync } from "node:fs";

import { de } from "~/test/setup";
import { describe, expect, it } from "bun:test";
import { parse } from "yaml";

import { readValues, unknownKeys, validate } from "./document";
import { needsUpgrade, upgrade } from "./upgrade";

const v29 = readFileSync("src/test/fixtures/config-0.29.yaml", "utf8");
const v30 = readFileSync("src/test/fixtures/config-0.30.yaml", "utf8");

/** Everything the conversion would otherwise add. */
const REST = `node:
  ephemeral:
    inactivity_timeout: 30m
derp:
  urls: []
  refresh_interval: 0
`;
const run = (text: string) => parse(upgrade(text).text) as unknown;

describe("needsUpgrade", () => {
  it("recognizes old files and leaves new ones alone", () => {
    expect(needsUpgrade(v29)).toBe(true);
    expect(needsUpgrade(v30)).toBe(false);
    expect(needsUpgrade(upgrade(v29).text)).toBe(false);
    expect(needsUpgrade("a: [")).toBe(false);
  });
});

describe("upgrade", () => {
  it("turns the 0.29 example into a file that 0.30 knows", () => {
    const { text, ignored } = upgrade(v29);
    expect(unknownKeys(text, "0.30")).toEqual([]);
    expect(validate(text, "0.30", de)).toEqual(validate(v29, "0.29", de));
    expect(ignored).toEqual([]);
  });
  it("keeps every value and every comment", () => {
    const { text } = upgrade(v29);
    const [before, after] = [readValues(v29, "0.29"), readValues(text, "0.30")];
    for (const [key, entry] of Object.entries(before))
      if (key in after && entry.set)
        expect([key, after[key]!.value]).toEqual([key, entry.value]);
    const comments = (t: string) =>
      t.split("\n").filter((l) => l.trim().startsWith("#"));
    expect(comments(text)).toEqual(comments(v29));
  });
  it("inverts the version check", () => {
    expect(run(`disable_check_updates: true # Ruhe\n${REST}`)).toMatchObject({
      check_updates: false,
    });
  });
  it("only turns on reloading of relays if it was on before", () => {
    const derp = (lines: string) =>
      (run(`derp:\n  urls: []\n${lines}`) as { derp: unknown }).derp;
    expect(
      derp("  auto_update_enabled: true\n  update_frequency: 6h\n"),
    ).toEqual({ urls: [], refresh_interval: "6h" });
    expect(
      derp("  auto_update_enabled: false\n  update_frequency: 6h\n"),
    ).toEqual({ urls: [], refresh_interval: 0 });
  });
  it("refers to the file with the client secret", () => {
    const { text } = upgrade(
      `oidc:\n  client_secret_path: /run/secret # von systemd\n  allowed_users: [a@b.de]\n${REST}`,
    );
    expect(text).toContain("client_secret: file:/run/secret # von systemd");
    expect(text).toContain("allowed_emails: [a@b.de]");
    expect(readValues(text, "0.30")["oidc.client_secret"]?.value).toBe(
      "file:/run/secret",
    );
  });
  it("collects the certificates under tls", () => {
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
  it("records what 0.30 defaults to differently", () => {
    expect(
      run("grpc_listen_addr: :50443\nprefixes:\n  v4: 100.64.0.0/10\n"),
    ).toEqual({
      prefixes: { v4: "100.64.0.0/10", v6: "" },
      node: { ephemeral: { inactivity_timeout: "120s" } },
      derp: { urls: [], refresh_interval: 0 },
    });
  });
  it("removes what never had any effect, and names it", () => {
    const { text, ignored } = upgrade(
      `sever_url: x\nunix_socket_permission: 0770\n${REST}`,
    );
    expect(ignored).toEqual(["sever_url"]);
    expect(parse(text)).not.toHaveProperty("sever_url");
    expect(text).toContain('unix_socket_permission: "0770"');
  });
  it("does not touch entries that are already converted", () => {
    const text = `check_updates: true\ndisable_check_updates: true\ntls:\n  cert_path: /neu\ntls_cert_path: /alt\ntls_key_path: /k\ncli:\n  timeout: 5s\n${REST}`;
    expect(run(text)).toMatchObject({
      check_updates: true,
      tls: { cert_path: "/neu", key_path: "/k" },
      cli: { timeout: "5s" },
    });
  });
});

describe("from 0.28 to 0.29", () => {
  const old = "oidc:\n  issuer: https://id.test\n  expiry: 90d # Quartal\n";
  it("moves the expiry", () => {
    expect(needsUpgrade(old, "0.28")).toBe(false);
    expect(needsUpgrade(old, "0.29")).toBe(true);
    const { text, randomPort } = upgrade(old, "0.29");
    expect(parse(text)).toEqual({
      oidc: { issuer: "https://id.test" },
      node: { expiry: "90d" },
    });
    expect(randomPort).toBe(false);
    expect(needsUpgrade(text, "0.29")).toBe(false);
  });
  it("keeps an expiry that is already set", () => {
    expect(
      parse(upgrade(`${old}node:\n  expiry: 30d\n`, "0.29").text),
    ).toMatchObject({ node: { expiry: "30d" } });
  });
  it("reports random ports, which belong in the access rules", () => {
    const { text, randomPort } = upgrade(
      "randomize_client_port: true\n",
      "0.29",
    );
    expect(randomPort).toBe(true);
    expect(text).not.toContain("randomize_client_port");
  });
  it("also gets to 0.30 in one step", () => {
    const { text } = upgrade(`${old}${REST}`);
    expect(unknownKeys(text, "0.30")).toEqual([]);
    expect(parse(text)).toMatchObject({ node: { expiry: "90d" } });
    expect(needsUpgrade(text)).toBe(false);
  });
});

describe("settings per version", () => {
  it("knows the expiry under the name of the respective version", () => {
    const text = "oidc:\n  expiry: 90d\nrandomize_client_port: true\n";
    for (const generation of ["0.27", "0.28"] as const)
      expect(unknownKeys(text, generation)).toEqual([]);
    expect(unknownKeys(text, "0.29").sort()).toEqual([
      "oidc.expiry",
      "randomize_client_port",
    ]);
    expect(unknownKeys("node:\n  expiry: 90d\n", "0.28")).not.toEqual([]);
  });
});
