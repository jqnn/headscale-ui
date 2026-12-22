/**
 * Anbieter, über die Headscale ab 0.30 Prüfeinträge für Zertifikate anlegt.
 * Namen und Pflichtangaben stammen aus "headscale check config".
 */
export type DnsProviderField = {
  key: string;
  label: string;
  secret?: boolean;
  optional?: boolean;
  placeholder?: string;
  help?: string;
  options?: string[];
};
export type DnsProvider = {
  name: string;
  label: string;
  fields: DnsProviderField[];
};

const secret = (key: string, label: string, help?: string) => ({
  key,
  label,
  help,
  secret: true,
});

export const DNS_PROVIDERS: DnsProvider[] = [
  {
    name: "cloudflare",
    label: "Cloudflare",
    fields: [
      secret(
        "api_token",
        "API-Token",
        "Braucht für deine Zone die Rechte Zone lesen und DNS bearbeiten.",
      ),
    ],
  },
  {
    name: "hetzner",
    label: "Hetzner",
    fields: [secret("api_token", "API-Token")],
  },
  {
    name: "digitalocean",
    label: "DigitalOcean",
    fields: [secret("auth_token", "API-Token")],
  },
  {
    name: "ovh",
    label: "OVH",
    fields: [
      {
        key: "endpoint",
        label: "Region",
        options: ["ovh-eu", "ovh-ca", "ovh-us"],
      },
      secret("application_key", "Application Key"),
      secret("application_secret", "Application Secret"),
      secret(
        "consumer_key",
        "Consumer Key",
        "Braucht GET, POST und DELETE auf /domain/zone/deine-domain/*.",
      ),
    ],
  },
  {
    name: "porkbun",
    label: "Porkbun",
    fields: [
      secret("api_key", "API-Schlüssel"),
      secret(
        "api_secret_key",
        "Geheimer API-Schlüssel",
        "Schalte bei Porkbun für die Domain auch „API Access“ ein.",
      ),
    ],
  },
  {
    name: "gigahost",
    label: "Gigahost",
    fields: [secret("api_key", "API-Schlüssel")],
  },
  {
    name: "googleclouddns",
    label: "Google Cloud DNS",
    fields: [
      { key: "gcp_project", label: "Projekt" },
      {
        key: "gcp_application_default",
        label: "Datei mit Zugangsdaten",
        help: "Pfad, wie Headscale ihn sieht. Leer gilt die Anmeldung des Servers.",
        optional: true,
      },
    ],
  },
  {
    name: "powerdns",
    label: "PowerDNS",
    fields: [
      {
        key: "server_url",
        label: "Adresse der API",
        placeholder: "http://powerdns:8081",
      },
      secret("api_token", "API-Schlüssel"),
      {
        key: "server_id",
        label: "Server-ID",
        placeholder: "localhost",
        optional: true,
      },
    ],
  },
  {
    name: "rfc2136",
    label: "Eigener DNS-Server (RFC 2136)",
    fields: [
      {
        key: "server",
        label: "Adresse",
        placeholder: "ns1.example.com:53",
      },
      { key: "key_name", label: "Name des TSIG-Schlüssels" },
      {
        key: "key_alg",
        label: "Verfahren",
        options: ["hmac-sha256", "hmac-sha512", "hmac-sha384", "hmac-sha1"],
      },
      secret("key", "TSIG-Schlüssel"),
    ],
  },
];

/** Darf angezeigt werden. Alles Unbekannte gilt als geheim. */
export const PUBLIC_FIELDS = new Set([
  "name",
  ...DNS_PROVIDERS.flatMap((p) =>
    p.fields.filter((f) => !f.secret).map((f) => f.key),
  ),
]);

/** Beschriftung der ersten Pflichtangabe, die fehlt. */
export function missingField(value: unknown): string | null {
  const given = (value ?? {}) as Record<string, unknown>;
  const provider = DNS_PROVIDERS.find((p) => p.name === given.name);
  return (
    provider?.fields.find((f) => !f.optional && !given[f.key])?.label ?? null
  );
}
