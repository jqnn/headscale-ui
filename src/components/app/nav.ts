import { Globe, Laptop, Settings2, ShieldCheck, Users } from "lucide-react";

export const NAV = [
  { href: "/geraete", label: "Geräte", icon: Laptop },
  { href: "/personen", label: "Personen", icon: Users },
  { href: "/zugriff", label: "Zugriff", icon: ShieldCheck },
  { href: "/dns", label: "Namen & DNS", short: "DNS", icon: Globe },
  {
    href: "/einstellungen",
    label: "Einstellungen",
    short: "Mehr",
    icon: Settings2,
  },
] as const;

export const SETTINGS_PAGES = [
  {
    href: "/einstellungen/anmeldung",
    label: "Anmeldung über Identity Provider",
    hint: "OIDC, SSO, Authentik, Keycloak, Google",
  },
  {
    href: "/einstellungen/schluessel",
    label: "Schlüssel",
    hint: "Beitrittsschlüssel, API-Schlüssel, Preauth Keys, OAuth",
  },
  {
    href: "/einstellungen/geraete",
    label: "Geräteverhalten",
    hint: "Ablauf, Taildrop, Updates, Bestätigung",
  },
  {
    href: "/einstellungen/server",
    label: "Server und HTTPS",
    hint: "TLS, Let’s Encrypt, Zertifikat, Proxy",
  },
  { href: "/einstellungen/relays", label: "Relays", hint: "DERP, STUN" },
  {
    href: "/einstellungen/adressen",
    label: "Adressbereiche",
    hint: "Prefixes, IPv4, IPv6",
  },
  {
    href: "/einstellungen/system",
    label: "System",
    hint: "Version, Neustart, Datenbank, Protokoll",
  },
  {
    href: "/einstellungen/datei",
    label: "config.yaml bearbeiten",
    hint: "YAML, Text",
  },
  {
    href: "/einstellungen/zugang",
    label: "Zugang zur Oberfläche",
    hint: "Konten, Passwort, API-Verbindung",
  },
  {
    href: "/einstellungen/verlauf",
    label: "Verlauf",
    hint: "Protokoll, Wiederherstellen, Audit",
  },
] as const;
