import { describe, expect, it } from "bun:test";

import { readValues } from "./document";
import { filesIn } from "./files";

const files = (text: string, generation: "0.29" | "0.30" = "0.30") =>
  filesIn(readValues(text, generation));

describe("files that belong to config.yaml", () => {
  it("are the database and the key, even if nothing is said about them", () => {
    expect(files("server_url: http://a")).toEqual({
      database: "/var/lib/headscale/db.sqlite",
      key: "/var/lib/headscale/noise_private.key",
      others: [],
    });
  });

  it("include everything that is stored elsewhere", () => {
    expect(
      files(
        `
database: { type: sqlite, sqlite: { path: db/hs.sqlite } }
noise: { private_key_path: /keys/noise.key }
policy: { mode: file, path: policy.hujson }
derp:
  paths: [/etc/headscale/derp.yaml]
  server: { enabled: true, private_key_path: /keys/derp.key }
dns: { extra_records_path: /etc/headscale/names.json }
oidc: { client_secret_path: /run/secrets/oidc }
`,
        "0.29",
      ),
    ).toEqual({
      database: "db/hs.sqlite",
      key: "/keys/noise.key",
      others: [
        "/keys/derp.key",
        "policy.hujson",
        "/etc/headscale/names.json",
        "/run/secrets/oidc",
        "/etc/headscale/derp.yaml",
      ],
    });
  });

  it("leave out what is not in use", () => {
    expect(
      files(`
policy: { mode: database, path: /etc/headscale/old.hujson }
derp: { server: { enabled: false, private_key_path: /keys/derp.key } }
`).others,
    ).toEqual([]);
  });

  it("include secrets with a file of their own", () => {
    expect(
      files(`
oidc: { client_secret: "file:/run/secrets/oidc" }
dns: { challenge: { provider: { name: x, api_token: "file:/run/secrets/dns" } } }
`).others,
    ).toEqual(["/run/secrets/dns", "/run/secrets/oidc"]);
  });

  it("have no database file with PostgreSQL", () => {
    expect(files("database: { type: postgres }").database).toBeNull();
  });
});
