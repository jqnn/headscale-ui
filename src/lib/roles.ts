import type { SectionId } from "~/lib/config/catalog";

/** From most to least. The texts are under `roles`. */
export const ROLES = [
  "owner",
  "admin",
  "network",
  "it",
  "auditor",
  "viewer",
  "member",
] as const;
export type Role = (typeof ROLES)[number];

export type Capability =
  /** View devices, people, rules and settings. */
  | "read"
  /** View history, keys and accounts. */
  | "audit"
  /** Rename, sign out, remove and add devices of all people. */
  | "devices"
  /** Tags and routes of devices. */
  | "routes"
  | "people"
  | "policy"
  /** DNS, address ranges and relays. */
  | "network"
  /** Sign-in to the network and device behavior. */
  | "features"
  /** Join keys for others. */
  | "keys"
  /** Accounts that may do no more than oneself. */
  | "accounts"
  /** Server, system, the whole config.yaml, API keys, restart. */
  | "admin"
  /** Transfer ownership. */
  | "owner";

const IT: Capability[] = [
  "read",
  "audit",
  "devices",
  "routes",
  "people",
  "features",
  "keys",
  "accounts",
];
const ADMIN: Capability[] = [...IT, "policy", "network", "admin"];

const CAPABILITIES: Record<Role, readonly Capability[]> = {
  owner: [...ADMIN, "owner"],
  admin: ADMIN,
  network: ["read", "routes", "policy", "network", "keys"],
  it: IT,
  auditor: ["read", "audit"],
  viewer: ["read"],
  // Only sees their own start page.
  member: [],
};

export const roleCan = (role: Role, capability: Capability) =>
  CAPABILITIES[role].includes(capability);

export const isRole = (value: unknown): value is Role =>
  ROLES.some((role) => role === value);

/**
 * Roles that someone may assign and whose accounts they may change: never more
 * permissions than they have themselves. The owner exists only once and only
 * changes by transferring ownership.
 */
export const assignable = (role: Role): Role[] =>
  roleCan(role, "accounts")
    ? ROLES.filter(
        (other) =>
          other !== "owner" &&
          CAPABILITIES[other].every((c) => roleCan(role, c)),
      )
    : [];

/** Which permission a section of config.yaml requires. */
export function sectionCapability(section: SectionId): Capability {
  switch (section) {
    case "dns":
    case "addresses":
    case "relays":
      return "network";
    case "oidc":
    case "devices":
      return "features";
    default:
      return "admin";
  }
}

/**
 * The role from an identity provider claim: a name, or a list that may also
 * contain other things. It cannot determine the owner.
 */
export function roleFrom(claim: unknown): Role | null {
  const names = (Array.isArray(claim) ? claim : [claim])
    .filter((name) => typeof name === "string")
    .map((name) => name.trim().toLowerCase());
  return ROLES.find((role) => role !== "owner" && names.includes(role)) ?? null;
}
