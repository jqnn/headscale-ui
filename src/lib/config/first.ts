import { applyChanges } from "./document";

/**
 * Every version from 0.27 on starts with this. Whatever is not mentioned has a
 * good default, and everything can be changed later in the interface.
 */
const TEXT = `# Written by headscale-ui. Everything in here can be changed there, too.

# Devices connect to this address.
server_url: ""
listen_addr: ""

noise:
  private_key_path: /var/lib/headscale/noise_private.key

database:
  type: sqlite
  sqlite:
    path: /var/lib/headscale/db.sqlite

# Devices get their addresses from here.
prefixes:
  v4: 100.64.0.0/10
  v6: fd7a:115c:a1e0::/48

# Relays for devices that cannot reach each other directly.
derp:
  urls:
    - https://controlplane.tailscale.com/derpmap/default

dns:
  magic_dns: true
  base_domain: ""
  # Devices also keep the DNS servers they already have.
  override_local_dns: false

# Access rules are kept in the database, where headscale-ui can change them.
policy:
  mode: database
`;

/** What Headscale needs to start for the very first time. */
export const firstConfig = ({
  serverUrl,
  baseDomain,
  port,
}: {
  serverUrl: string;
  baseDomain: string;
  port: string;
}): string =>
  applyChanges(TEXT, "0.30", {
    server_url: serverUrl,
    listen_addr: `0.0.0.0:${port}`,
    "dns.base_domain": baseDomain,
  });
