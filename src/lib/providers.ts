import type { MessageKey } from "~/i18n";

/** Hilfen für gängige Identity Provider. */
export type Provider = {
  id: string;
  title: string;
  issuer: string;
  /** Adresse steht fest und muss nicht eingegeben werden. */
  fixed?: boolean;
  matches: RegExp;
  steps: MessageKey[];
  pkce?: boolean;
  unverifiedEmail?: boolean;
};

export const IDENTITY_PROVIDERS: Provider[] = [
  {
    id: "authentik",
    title: "Authentik",
    issuer: "https://auth.example.com/application/o/headscale/",
    matches: /\/application\/o\//,
    steps: [
      "identity.authentik.client",
      "identity.authentik.redirect",
      "identity.authentik.issuer",
    ],
    pkce: true,
    unverifiedEmail: true,
  },
  {
    id: "keycloak",
    title: "Keycloak",
    issuer: "https://keycloak.example.com/realms/REALM",
    matches: /\/realms\//,
    steps: [
      "identity.keycloak.client",
      "identity.keycloak.redirect",
      "identity.keycloak.secret",
    ],
    pkce: true,
  },
  {
    id: "google",
    title: "Google",
    issuer: "https://accounts.google.com",
    fixed: true,
    matches: /^https:\/\/accounts\.google\.com/,
    steps: ["identity.google.client", "identity.google.redirect"],
    pkce: true,
  },
  {
    id: "microsoft",
    title: "Microsoft",
    issuer: "https://login.microsoftonline.com/TENANT-ID/v2.0",
    matches: /login\.microsoftonline\.com/,
    steps: [
      "identity.microsoft.client",
      "identity.microsoft.secret",
      "identity.microsoft.tenant",
    ],
    pkce: true,
    unverifiedEmail: true,
  },
  {
    id: "authelia",
    title: "Authelia",
    issuer: "https://auth.example.com",
    matches: /authelia/,
    steps: ["identity.authelia.client", "identity.authelia.redirect"],
    pkce: true,
  },
  {
    id: "pocket-id",
    title: "Pocket ID",
    issuer: "https://id.example.com",
    matches: /pocket/,
    steps: ["identity.pocketId.client", "identity.pocketId.secret"],
    pkce: true,
  },
];

export const OTHER: Provider = {
  id: "other",
  title: "Other",
  issuer: "https://login.example.com",
  matches: /$^/,
  steps: ["identity.other.client", "identity.other.redirect"],
};
