import { Globe, Laptop, Settings2, ShieldCheck, Users } from "lucide-react";

export const NAV = [
  { href: "/geraete", label: "nav.devices", icon: Laptop },
  { href: "/personen", label: "nav.people", icon: Users },
  { href: "/zugriff", label: "nav.access", icon: ShieldCheck },
  { href: "/dns", label: "nav.dns", short: "nav.dnsShort", icon: Globe },
  {
    href: "/einstellungen",
    label: "nav.settings",
    short: "nav.more",
    icon: Settings2,
  },
] as const;

export const SETTINGS_PAGES = [
  {
    href: "/einstellungen/anmeldung",
    label: "nav.oidc",
    hint: "nav.hints.oidc",
  },
  {
    href: "/einstellungen/schluessel",
    label: "nav.keys",
    hint: "nav.hints.keys",
  },
  {
    href: "/einstellungen/geraete",
    label: "nav.deviceSettings",
    hint: "nav.hints.deviceSettings",
  },
  {
    href: "/einstellungen/server",
    label: "nav.server",
    hint: "nav.hints.server",
  },
  {
    href: "/einstellungen/relays",
    label: "nav.relays",
    hint: "nav.hints.relays",
  },
  {
    href: "/einstellungen/adressen",
    label: "nav.addresses",
    hint: "nav.hints.addresses",
  },
  {
    href: "/einstellungen/system",
    label: "nav.system",
    hint: "nav.hints.system",
  },
  {
    href: "/einstellungen/datei",
    label: "nav.file",
    hint: "nav.hints.file",
  },
  {
    href: "/einstellungen/zugang",
    label: "nav.accounts",
    hint: "nav.hints.accounts",
  },
  {
    href: "/einstellungen/verlauf",
    label: "nav.history",
    hint: "nav.hints.history",
  },
] as const;
