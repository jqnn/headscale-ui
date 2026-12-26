/**
 * Uniform model for the interface. The two APIs of Headscale (/api/v1 up to
 * 0.29, /api/headscale/v0 from 0.30 on) are mapped to it, so that no page needs
 * to know which one it is talking to.
 */
export const GENERATIONS = ["0.27", "0.28", "0.29", "0.30"] as const;
export type Generation = (typeof GENERATIONS)[number];

export const atLeast = (generation: Generation, min: Generation) =>
  GENERATIONS.indexOf(generation) >= GENERATIONS.indexOf(min);

/** Which generation a version number belongs to. */
export function generationOf(version: string): Generation {
  const match = /^v?(\d+)\.(\d+)/.exec(version);
  // Self-built versions are called "dev" and correspond to the latest state.
  if (!match) return "0.30";
  const [major, minor] = [Number(match[1]), Number(match[2])];
  if (major > 0 || minor >= 30) return "0.30";
  return minor >= 29 ? "0.29" : minor === 28 ? "0.28" : "0.27";
}

export type HsUserRef = { id: string; name: string; displayName: string };

export type HsNode = {
  id: string;
  name: string;
  hostname: string;
  nodeKey: string;
  machineKey: string;
  addresses: string[];
  online: boolean;
  lastSeen: string | null;
  created: string;
  expiry: string | null;
  expired: boolean;
  /** null for devices that run through tags instead of a person. */
  owner: HsUserRef | null;
  tags: string[];
  advertisedRoutes: string[];
  enabledRoutes: string[];
  registerMethod: "authKey" | "cli" | "oidc" | "";
  /** Only known from 0.30 on. */
  os: string | null;
  clientVersion: string | null;
  updateAvailable: boolean;
  ephemeral: boolean | null;
  approved: boolean;
  /** Locked out by someone here, since when. Headscale does not know this. */
  blocked?: string;
};

/** How well a device can be reached directly, from what it reports itself. */
export type HsConnection = {
  udp: boolean;
  /** Its router uses a different port for every destination. */
  hardNat: boolean;
  /** Its router opens ports on request (UPnP, NAT-PMP or PCP). */
  portMapping: boolean;
  ipv6: boolean;
  /** Set on the device itself: it does not accept any connections. */
  shieldsUp: boolean;
  /** Where others try to reach it directly. */
  endpoints: string[];
  /** The join key it came with, if any. */
  keyId: string | null;
};

type Named = { id: string; name: string };
/** The devices an SSH sign-in goes from and to. */
export type HsSshRequest = { source: Named | null; destination: Named | null };

export type HsUser = HsUserRef & {
  email: string;
  provider: "local" | "oidc";
  providerId: string;
  avatar: string | null;
  created: string;
};

export type HsAuthKey = {
  id: string;
  prefix: string;
  description: string;
  user: HsUserRef | null;
  tags: string[];
  reusable: boolean;
  ephemeral: boolean;
  used: boolean;
  created: string | null;
  expiry: string | null;
  state: "valid" | "used" | "expired" | "revoked";
};

export type HsApiKey = {
  id: string;
  prefix: string;
  created: string | null;
  expiry: string | null;
  lastSeen: string | null;
  state: "valid" | "expired" | "revoked";
};

export type HsOAuthClient = {
  id: string;
  description: string;
  scopes: string[];
  tags: string[];
  created: string | null;
  state: "valid" | "revoked";
};

export type HsPolicy = {
  text: string;
  updated: string | null;
  mode: "database" | "file" | "unknown";
};

export type HsHealth = {
  healthy: boolean;
  database: boolean;
  warnings: { code: string; message: string }[];
};

export type NewAuthKey = {
  userId?: string;
  tags?: string[];
  reusable: boolean;
  ephemeral: boolean;
  expiry: string;
  description?: string;
  /** Whether devices join with this key without approval (from 0.30 on). */
  preapproved: boolean;
};
