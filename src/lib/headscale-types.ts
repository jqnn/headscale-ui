/**
 * Uniform model for the interface. The two API generations of Headscale
 * (/api/v1 up to 0.29, /api/headscale/v0 from 0.30 on) are mapped to it, so
 * that no page has to know which one it is talking to.
 */
export type Generation = "0.29" | "0.30";

export type HsUserRef = { id: string; name: string; displayName: string };

export type HsNode = {
  id: string;
  name: string;
  hostname: string;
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
};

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
};
