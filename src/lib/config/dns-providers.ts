import type { MessageKey } from "~/i18n";

/**
 * Providers through which Headscale creates validation records for certificates
 * from 0.30 on. Names and required fields come from "headscale check config".
 */
export type DnsProviderField = {
  key: string;
  label: MessageKey;
  secret?: boolean;
  optional?: boolean;
  placeholder?: string;
  help?: MessageKey;
  options?: string[];
};
export type DnsProvider = {
  name: string;
  label: string;
  fields: DnsProviderField[];
};

const secret = (key: string, label: MessageKey, help?: MessageKey) => ({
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
      secret("api_token", "dnsProvider.apiToken", "dnsProvider.cloudflareHelp"),
    ],
  },
  {
    name: "hetzner",
    label: "Hetzner",
    fields: [secret("api_token", "dnsProvider.apiToken")],
  },
  {
    name: "digitalocean",
    label: "DigitalOcean",
    fields: [secret("auth_token", "dnsProvider.apiToken")],
  },
  {
    name: "ovh",
    label: "OVH",
    fields: [
      {
        key: "endpoint",
        label: "dnsProvider.region",
        options: ["ovh-eu", "ovh-ca", "ovh-us"],
      },
      secret("application_key", "dnsProvider.applicationKey"),
      secret("application_secret", "dnsProvider.applicationSecret"),
      secret("consumer_key", "dnsProvider.consumerKey", "dnsProvider.ovhHelp"),
    ],
  },
  {
    name: "porkbun",
    label: "Porkbun",
    fields: [
      secret("api_key", "dnsProvider.apiKey"),
      secret(
        "api_secret_key",
        "dnsProvider.secretApiKey",
        "dnsProvider.porkbunHelp",
      ),
    ],
  },
  {
    name: "gigahost",
    label: "Gigahost",
    fields: [secret("api_key", "dnsProvider.apiKey")],
  },
  {
    name: "googleclouddns",
    label: "Google Cloud DNS",
    fields: [
      { key: "gcp_project", label: "dnsProvider.project" },
      {
        key: "gcp_application_default",
        label: "dnsProvider.credentialsFile",
        help: "dnsProvider.credentialsFileHelp",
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
        label: "dnsProvider.apiUrl",
        placeholder: "http://powerdns:8081",
      },
      secret("api_token", "dnsProvider.apiKey"),
      {
        key: "server_id",
        label: "dnsProvider.serverId",
        placeholder: "localhost",
        optional: true,
      },
    ],
  },
  {
    name: "rfc2136",
    label: "RFC 2136",
    fields: [
      {
        key: "server",
        label: "dnsProvider.address",
        placeholder: "ns1.example.com:53",
      },
      { key: "key_name", label: "dnsProvider.keyName" },
      {
        key: "key_alg",
        label: "dnsProvider.algorithm",
        options: ["hmac-sha256", "hmac-sha512", "hmac-sha384", "hmac-sha1"],
      },
      secret("key", "dnsProvider.tsigKey"),
    ],
  },
];

/** May be displayed. Everything unknown is considered secret. */
export const PUBLIC_FIELDS = new Set([
  "name",
  ...DNS_PROVIDERS.flatMap((p) =>
    p.fields.filter((f) => !f.secret).map((f) => f.key),
  ),
]);

/** Label of the first required field that is missing. */
export function missingField(value: unknown): MessageKey | null {
  const given = (value ?? {}) as Record<string, unknown>;
  const provider = DNS_PROVIDERS.find((p) => p.name === given.name);
  return (
    provider?.fields.find((f) => !f.optional && !given[f.key])?.label ?? null
  );
}
