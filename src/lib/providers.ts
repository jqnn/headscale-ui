/** Hilfen für gängige Identity Provider. */
export type Provider = {
  id: string;
  title: string;
  issuer: string;
  /** Adresse steht fest und muss nicht eingegeben werden. */
  fixed?: boolean;
  matches: RegExp;
  steps: string[];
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
      "Lege unter Anwendungen einen Provider vom Typ OAuth2/OpenID an, Client-Typ vertraulich.",
      "Trage die Weiterleitungsadresse von unten ein und wähle einen Signaturschlüssel.",
      "Verbinde den Provider mit einer Anwendung. Die Adresse steht dort als OpenID Configuration Issuer.",
    ],
    pkce: true,
    unverifiedEmail: true,
  },
  {
    id: "keycloak",
    title: "Keycloak",
    issuer: "https://keycloak.example.com/realms/mein-realm",
    matches: /\/realms\//,
    steps: [
      "Lege im Realm einen Client mit OpenID Connect an und schalte Client Authentication ein.",
      "Trage die Weiterleitungsadresse von unten unter Valid redirect URIs ein.",
      "Das Secret steht danach unter Credentials.",
    ],
    pkce: true,
  },
  {
    id: "google",
    title: "Google",
    issuer: "https://accounts.google.com",
    fixed: true,
    matches: /^https:\/\/accounts\.google\.com/,
    steps: [
      "Lege in der Google Cloud Console unter APIs und Dienste neue Anmeldedaten an, Typ OAuth-Client-ID, Webanwendung.",
      "Trage die Weiterleitungsadresse von unten als autorisierte Weiterleitungs-URI ein.",
    ],
    pkce: true,
  },
  {
    id: "microsoft",
    title: "Microsoft",
    issuer: "https://login.microsoftonline.com/TENANT-ID/v2.0",
    matches: /login\.microsoftonline\.com/,
    steps: [
      "Lege in Entra ID eine App-Registrierung an, Plattform Web, mit der Weiterleitungsadresse von unten.",
      "Erstelle unter Zertifikate und Geheimnisse ein Secret. Kopiere den Wert, nicht die ID.",
      "Ersetze TENANT-ID durch die Verzeichnis-ID.",
    ],
    pkce: true,
    unverifiedEmail: true,
  },
  {
    id: "authelia",
    title: "Authelia",
    issuer: "https://auth.example.com",
    matches: /authelia/,
    steps: [
      "Ergänze in der Authelia-Konfiguration unter identity_providers.oidc.clients einen vertraulichen Client.",
      "Trage die Weiterleitungsadresse von unten unter redirect_uris ein.",
    ],
    pkce: true,
  },
  {
    id: "pocket-id",
    title: "Pocket ID",
    issuer: "https://id.example.com",
    matches: /pocket/,
    steps: [
      "Lege unter OIDC-Clients einen neuen Client an und trage die Weiterleitungsadresse von unten als Callback-URL ein.",
      "Client-ID und Secret zeigt Pocket ID direkt danach an.",
    ],
    pkce: true,
  },
];

export const OTHER: Provider = {
  id: "other",
  title: "Anderer",
  issuer: "https://login.example.com",
  matches: /$^/,
  steps: [
    "Lege beim Anbieter einen vertraulichen OpenID-Connect-Client für eine Webanwendung an.",
    "Trage dort die Weiterleitungsadresse von unten ein.",
  ],
};
