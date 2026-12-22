/**
 * Einheitliches Modell für die Oberfläche. Die beiden API-Generationen von
 * Headscale (/api/v1 bis 0.29, /api/headscale/v0 ab 0.30) werden darauf
 * abgebildet, damit keine Seite wissen muss, mit welcher sie spricht.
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
  /** null bei Geräten, die über Tags statt über eine Person laufen. */
  owner: HsUserRef | null;
  tags: string[];
  advertisedRoutes: string[];
  enabledRoutes: string[];
  registerMethod: "authKey" | "cli" | "oidc" | "";
  /** Nur ab 0.30 bekannt. */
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
