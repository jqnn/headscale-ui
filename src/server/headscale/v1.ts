import "server-only";

import { barePrefix } from "~/lib/api-key";
import type { HsNode, HsUserRef } from "~/lib/headscale-types";
import type { HeadscaleClient } from "./client";
import { getI18n } from "~/i18n/server";
import { HeadscaleError, isPast, time, type Http } from "./http";

type V1User = {
  id: string;
  name: string;
  displayName: string;
  email: string;
  provider: string;
  providerId: string;
  profilePicUrl: string;
  createdAt: string;
};
type V1PreAuthKey = {
  id: string;
  key: string;
  user: V1User | null;
  reusable: boolean;
  ephemeral: boolean;
  used: boolean;
  expiration: string | null;
  createdAt: string | null;
  aclTags: string[];
};
type V1Node = {
  id: string;
  name: string;
  givenName: string;
  ipAddresses: string[];
  user: V1User | null;
  lastSeen: string | null;
  expiry: string | null;
  createdAt: string;
  registerMethod: string;
  online: boolean;
  approvedRoutes: string[];
  availableRoutes: string[];
  tags: string[];
  preAuthKey: V1PreAuthKey | null;
};

const METHODS: Record<string, HsNode["registerMethod"]> = {
  REGISTER_METHOD_AUTH_KEY: "authKey",
  REGISTER_METHOD_CLI: "cli",
  REGISTER_METHOD_OIDC: "oidc",
};

const ref = (user: V1User | null): HsUserRef | null =>
  user && { id: user.id, name: user.name, displayName: user.displayName };

const unsupported = async () =>
  new HeadscaleError((await getI18n()).t("errors.needs30"), 501);

/** Headscale up to 0.29. */
export function v1Client(http: Http, version: string): HeadscaleClient {
  const base = "/api/v1";
  const post = (path: string, body?: unknown) =>
    http<unknown>(base + path, { method: "POST", body: body ?? {} });

  return {
    generation: "0.29",
    version,

    async health() {
      const h = await http<{ databaseConnectivity?: boolean }>(
        base + "/health",
      );
      const database = h.databaseConnectivity ?? false;
      return { healthy: database, database, warnings: [] };
    },

    async nodes() {
      const { nodes } = await http<{ nodes: V1Node[] }>(base + "/node");
      return nodes.map((n): HsNode => {
        const expiry = time(n.expiry);
        return {
          id: n.id,
          name: n.givenName || n.name,
          hostname: n.name,
          addresses: n.ipAddresses,
          online: n.online,
          lastSeen: time(n.lastSeen),
          created: n.createdAt,
          expiry,
          expired: isPast(expiry),
          owner: n.tags.length ? null : ref(n.user),
          tags: n.tags,
          advertisedRoutes: n.availableRoutes,
          enabledRoutes: n.approvedRoutes,
          registerMethod: METHODS[n.registerMethod] ?? "",
          os: null,
          clientVersion: null,
          updateAvailable: false,
          ephemeral: n.preAuthKey?.ephemeral ?? null,
          approved: true,
        };
      });
    },
    async renameNode(id, name) {
      await post(`/node/${id}/rename/${encodeURIComponent(name)}`);
    },
    async setTags(id, tags) {
      await post(`/node/${id}/tags`, { tags });
    },
    async setRoutes(id, routes) {
      await post(`/node/${id}/approve_routes`, { routes });
    },
    async setExpiry(id, expiry) {
      await http(`${base}/node/${id}/expire`, {
        method: "POST",
        query:
          expiry === null
            ? { disableExpiry: "true" }
            : expiry === "now"
              ? {}
              : { expiry },
      });
    },
    async deleteNode(id) {
      await http(`${base}/node/${id}`, { method: "DELETE" });
    },
    async registerNode(authId, user) {
      const { node } = await http<{ node: V1Node }>(`${base}/auth/register`, {
        method: "POST",
        body: { user: user.name, authId },
      });
      return node.givenName || node.name;
    },
    async approveNode() {
      throw await unsupported();
    },
    async updateNodeClient() {
      throw await unsupported();
    },

    async users() {
      const { users } = await http<{ users: V1User[] }>(base + "/user");
      return users.map((u) => ({
        ...ref(u)!,
        email: u.email,
        provider:
          u.provider === "oidc" ? ("oidc" as const) : ("local" as const),
        providerId: u.providerId,
        avatar: u.profilePicUrl || null,
        created: u.createdAt,
      }));
    },
    async createUser(input) {
      await post("/user", input);
    },
    async renameUser(id, name) {
      await post(`/user/${id}/rename/${encodeURIComponent(name)}`);
    },
    async deleteUser(id) {
      await http(`${base}/user/${id}`, { method: "DELETE" });
    },

    async authKeys() {
      const { preAuthKeys } = await http<{ preAuthKeys: V1PreAuthKey[] }>(
        base + "/preauthkey",
      );
      return preAuthKeys.map((k) => {
        const expiry = time(k.expiration);
        return {
          id: k.id,
          prefix: k.key,
          description: "",
          user: ref(k.user),
          tags: k.aclTags,
          reusable: k.reusable,
          ephemeral: k.ephemeral,
          used: k.used,
          created: time(k.createdAt),
          expiry,
          state: isPast(expiry)
            ? ("expired" as const)
            : k.used && !k.reusable
              ? ("used" as const)
              : ("valid" as const),
        };
      });
    },
    async createAuthKey(input) {
      const { preAuthKey } = await http<{ preAuthKey: V1PreAuthKey }>(
        base + "/preauthkey",
        {
          method: "POST",
          body: {
            user: input.userId,
            aclTags: input.tags ?? [],
            reusable: input.reusable,
            ephemeral: input.ephemeral,
            expiration: input.expiry,
          },
        },
      );
      return preAuthKey.key;
    },
    async revokeAuthKey(id) {
      await http(`${base}/preauthkey`, { method: "DELETE", query: { id } });
    },

    async apiKeys() {
      const { apiKeys } = await http<{
        apiKeys: {
          id: string;
          prefix: string;
          expiration: string | null;
          createdAt: string | null;
          lastSeen: string | null;
        }[];
      }>(base + "/apikey");
      return apiKeys.map((k) => {
        const expiry = time(k.expiration);
        return {
          id: k.id,
          prefix: k.prefix,
          created: time(k.createdAt),
          expiry,
          lastSeen: time(k.lastSeen),
          state: isPast(expiry) ? ("expired" as const) : ("valid" as const),
        };
      });
    },
    async createApiKey(expiry) {
      const { apiKey } = await http<{ apiKey: string }>(base + "/apikey", {
        method: "POST",
        body: { expiration: expiry },
      });
      return apiKey;
    },
    async revokeApiKey({ prefix }) {
      // Headscale expects the bare prefix and rejects an additional ID.
      await http(`${base}/apikey/${encodeURIComponent(barePrefix(prefix))}`, {
        method: "DELETE",
      });
    },

    async oauthClients() {
      return [];
    },
    async createOAuthClient() {
      throw await unsupported();
    },
    async deleteOAuthClient() {
      throw await unsupported();
    },

    async policy() {
      try {
        const p = await http<{ policy: string; updatedAt: string | null }>(
          base + "/policy",
        );
        return { text: p.policy, updated: time(p.updatedAt), mode: "unknown" };
      } catch (error) {
        // 0.29 responds with 500 if there are no rules: file mode without a
        // path, or a database that is still empty.
        if (
          error instanceof HeadscaleError &&
          error.status !== 0 &&
          /path ""|not found/i.test(error.message)
        )
          return { text: "", updated: null, mode: "unknown" };
        throw error;
      }
    },
    async checkPolicy(text) {
      await post("/policy/check", { policy: text });
    },
    async setPolicy(text) {
      await http(base + "/policy", { method: "PUT", body: { policy: text } });
    },
  };
}
