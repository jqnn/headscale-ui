import { Globe, Laptop, Settings2, ShieldCheck, Users } from "lucide-react";

import type { Capability } from "~/lib/roles";

export const NAV = [
  { href: "/devices", label: "nav.devices", icon: Laptop },
  { href: "/people", label: "nav.people", icon: Users },
  { href: "/access", label: "nav.access", icon: ShieldCheck },
  { href: "/dns", label: "nav.dns", short: "nav.dnsShort", icon: Globe },
  {
    href: "/settings",
    label: "nav.settings",
    short: "nav.more",
    icon: Settings2,
  },
] as const;

export const SETTINGS_PAGES = [
  {
    href: "/settings/oidc",
    label: "nav.oidc",
    hint: "nav.hints.oidc",
  },
  {
    href: "/settings/keys",
    label: "nav.keys",
    hint: "nav.hints.keys",
  },
  {
    href: "/settings/devices",
    label: "nav.deviceSettings",
    hint: "nav.hints.deviceSettings",
  },
  {
    href: "/settings/server",
    label: "nav.server",
    hint: "nav.hints.server",
  },
  {
    href: "/settings/relays",
    label: "nav.relays",
    hint: "nav.hints.relays",
  },
  {
    href: "/settings/addresses",
    label: "nav.addresses",
    hint: "nav.hints.addresses",
  },
  {
    href: "/settings/system",
    label: "nav.system",
    hint: "nav.hints.system",
  },
  {
    href: "/settings/log",
    label: "nav.log",
    hint: "nav.hints.log",
  },
  {
    href: "/settings/file",
    label: "nav.file",
    hint: "nav.hints.file",
  },
  {
    href: "/settings/backup",
    label: "nav.backup",
    hint: "nav.hints.backup",
  },
  {
    href: "/settings/notifications",
    label: "nav.notifications",
    hint: "nav.hints.notifications",
  },
  {
    href: "/settings/accounts",
    label: "nav.accounts",
    hint: "nav.hints.accounts",
  },
  {
    href: "/settings/history",
    label: "nav.history",
    hint: "nav.hints.history",
  },
] as const;

/** Pages for which viewing is not enough: one of these permissions is needed. */
const NEEDS: Record<string, Capability[]> = {
  "/settings/keys": ["keys", "audit"],
  "/settings/file": ["admin", "audit"],
  "/settings/log": ["admin", "audit"],
  "/settings/backup": ["admin"],
  "/settings/notifications": ["admin"],
  "/settings/history": ["audit", "policy"],
};

export const mayOpen = (href: string, can: (c: Capability) => boolean) =>
  NEEDS[href]?.some(can) ?? true;
