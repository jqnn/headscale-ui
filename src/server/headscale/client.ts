import "server-only";

import type {
  Generation,
  HsApiKey,
  HsAuthKey,
  HsHealth,
  HsNode,
  HsOAuthClient,
  HsPolicy,
  HsUser,
  NewAuthKey,
} from "~/lib/headscale-types";

export interface HeadscaleClient {
  readonly generation: Generation;
  readonly version: string;

  health(): Promise<HsHealth>;

  nodes(): Promise<HsNode[]>;
  renameNode(id: string, name: string): Promise<void>;
  setTags(id: string, tags: string[]): Promise<void>;
  setRoutes(id: string, routes: string[]): Promise<void>;
  /** null: never expires. "now": log out immediately. */
  setExpiry(id: string, expiry: string | null): Promise<void>;
  deleteNode(id: string): Promise<void>;
  /** Registers a waiting device for a person. */
  registerNode(
    authId: string,
    user: { id: string; name: string },
    /** Whether a new device is also approved with it (from 0.30 on). */
    approve: boolean,
  ): Promise<string>;
  approveNode(id: string): Promise<void>;
  /** false: the device does not accept remote updates. */
  updateNodeClient(id: string): Promise<boolean>;

  users(): Promise<HsUser[]>;
  createUser(input: {
    name: string;
    displayName?: string;
    email?: string;
  }): Promise<void>;
  renameUser(id: string, name: string): Promise<void>;
  deleteUser(id: string): Promise<void>;

  authKeys(): Promise<HsAuthKey[]>;
  createAuthKey(input: NewAuthKey): Promise<string>;
  revokeAuthKey(id: string): Promise<void>;

  apiKeys(): Promise<HsApiKey[]>;
  createApiKey(expiry: string): Promise<string>;
  revokeApiKey(key: { id: string; prefix: string }): Promise<void>;

  oauthClients(): Promise<HsOAuthClient[]>;
  createOAuthClient(input: {
    description: string;
    scopes: string[];
    tags: string[];
  }): Promise<{ id: string; key: string }>;
  deleteOAuthClient(id: string): Promise<void>;

  policy(): Promise<HsPolicy>;
  /** Throws with Headscale's reason if the rules are invalid. */
  checkPolicy(text: string): Promise<void>;
  setPolicy(text: string): Promise<void>;
}
