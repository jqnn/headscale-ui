import "server-only";

import type {
  HsApiKey,
  HsAuthKey,
  HsNode,
  HsOAuthClient,
  HsSshRequest,
  HsUserRef,
} from "~/lib/headscale-types";
import { withoutTests } from "~/lib/policy/bans";
import type { HeadscaleClient } from "./client";
import { getI18n } from "~/i18n/server";
import { HeadscaleError, once, time, type Http } from "./http";

type V0User = {
  id: string;
  name: string;
  loginName: string;
  displayName: string;
  email: string;
  provider: string;
  providerId: string;
  profilePicUrl: string;
  created: string;
};
type V0Owner = { user: V0User | null; tags: string[] };
type V0Node = {
  id: string;
  name: string;
  hostname: string;
  nodeKey: string;
  machineKey: string;
  addresses: string[];
  connectedToControl: boolean;
  lastSeen: string | null;
  created: string;
  expiry: string | null;
  expired: boolean;
  owner: V0Owner;
  advertisedRoutes: string[];
  enabledRoutes: string[];
  registerMethod: HsNode["registerMethod"];
  os: string;
  clientVersion: string;
  updateAvailable: boolean;
  ephemeral: boolean;
  approved: boolean;
};

/** From the API that Tailscale's own tools use as well. */
type V2Device = {
  blocksIncomingConnections: boolean;
  /** Despite its name the ID of the join key. */
  oauthClientId?: string;
  clientConnectivity: {
    endpoints: string[];
    mappingVariesByDestIP: boolean;
    clientSupports: Record<"udp" | "ipv6" | "upnp" | "pmp" | "pcp", boolean>;
  };
};

const ref = (user: V0User | null): HsUserRef | null =>
  user && {
    id: user.id,
    // People created through OIDC sometimes have no name, only an address.
    name: user.name || user.loginName,
    displayName: user.displayName,
  };

/** Lists what is wrong with the rules, in the words of older versions. */
function withMistakes(error: unknown): unknown {
  if (!(error instanceof HeadscaleError) || error.code !== "policy_invalid")
    return error;
  const { policyErrors = [], failedTests = [] } = (error.details ?? {}) as {
    policyErrors?: { message: string }[];
    failedTests?: { src: string; dst: string; want: string }[];
  };
  const mistakes = [
    ...policyErrors.map(({ message }) => message),
    ...failedTests.map(
      ({ src, dst, want }) =>
        `${src} -> ${dst}: expected ${want === "deny" ? "DENIED" : "ALLOWED"}`,
    ),
  ];
  return mistakes.length
    ? new HeadscaleError(mistakes.join("\n"), error.status, error.code)
    : error;
}

/** Headscale from 0.30 on. */
export function v0Client(http: Http, version: string): HeadscaleClient {
  const base = "/api/headscale/v0";

  async function all<T>(path: string, field: string): Promise<T[]> {
    const items: T[] = [];
    let pageToken: string | undefined;
    do {
      const page: Record<string, unknown> = await http(base + path, {
        query: { pageToken },
      });
      const entries = (page[field] as T[] | undefined) ?? [];
      const next = page.nextPageToken as string | undefined;
      // Usually everything fits on one page, and then `once` recognizes it.
      if (!pageToken && !next) return entries;
      items.push(...entries);
      pageToken = next;
    } while (pageToken);
    return items;
  }
  const send = <T = unknown>(method: string, path: string, body?: unknown) =>
    http<T>(base + path, { method, body });
  const putPolicy = async (policy: string, query?: { dryRun: string }) => {
    await http(base + "/policy", {
      method: "PUT",
      query,
      body: { policy },
    }).catch((error: unknown) => {
      throw withMistakes(error);
    });
  };

  return {
    generation: "0.30",
    version,

    async health() {
      const h = await http<{
        healthy: boolean;
        databaseConnectivity: boolean;
        warnings: { code: string; message: string }[] | null;
      }>(base + "/health");
      return {
        healthy: h.healthy,
        database: h.databaseConnectivity,
        warnings: (h.warnings ?? []).map(({ code, message }) => ({
          code,
          message,
        })),
      };
    },

    async nodes() {
      const nodes = await all<V0Node>("/nodes", "nodes");
      return once(nodes, (n): HsNode => ({
        id: n.id,
        name: n.name,
        hostname: n.hostname,
        nodeKey: n.nodeKey,
        machineKey: n.machineKey,
        addresses: n.addresses,
        online: n.connectedToControl,
        lastSeen: time(n.lastSeen),
        created: n.created,
        expiry: time(n.expiry),
        expired: n.expired,
        owner: ref(n.owner.user),
        tags: n.owner.tags ?? [],
        advertisedRoutes: n.advertisedRoutes,
        enabledRoutes: n.enabledRoutes,
        registerMethod: n.registerMethod,
        os: n.os || null,
        clientVersion: n.clientVersion || null,
        updateAvailable: n.updateAvailable,
        ephemeral: n.ephemeral,
        approved: n.approved,
      }));
    },
    async renameNode(id, name) {
      await send("PATCH", `/nodes/${id}`, { name });
    },
    async setTags(id, tags) {
      await send("PUT", `/nodes/${id}/tags`, { tags });
    },
    async setRoutes(id, routes) {
      await send("PUT", `/nodes/${id}/routes`, { routes });
    },
    async setExpiry(id, expiry) {
      if (expiry === "now") await send("POST", `/nodes/${id}/expire`);
      else await send("PATCH", `/nodes/${id}`, { expiry });
    },
    async deleteNode(id) {
      await send("DELETE", `/nodes/${id}`);
    },
    async registerNode(authId, user, approve) {
      // Headscale always approves devices added by hand right away. Whoever is
      // not allowed to approve must not be able to bypass approval like this.
      const mustWait =
        !approve &&
        (
          await http<{ devicesApprovalOn: boolean }>(
            "/api/v2/tailnet/-/settings",
          )
        ).devicesApprovalOn;
      const approved = mustWait
        ? (await all<V0Node>("/nodes", "nodes")).filter((n) => n.approved)
        : [];
      const node = await send<V0Node>(
        "POST",
        `/auth-requests/${encodeURIComponent(authId)}/register`,
        { userId: user.id },
      );
      if (mustWait && !approved.some((n) => n.id === node.id))
        try {
          await send("PUT", `/nodes/${node.id}/approval`, { approved: false });
        } catch (error) {
          await send("DELETE", `/nodes/${node.id}`);
          throw error;
        }
      return node.name;
    },
    async setApproval(id, approved) {
      await send("PUT", `/nodes/${id}/approval`, { approved });
    },
    async connection(id) {
      const d = await http<V2Device>(`/api/v2/device/${id}`, {
        query: { fields: "all" },
      });
      const { endpoints, mappingVariesByDestIP, clientSupports } =
        d.clientConnectivity;
      const { udp, ipv6, upnp, pmp, pcp } = clientSupports;
      return {
        udp,
        hardNat: mappingVariesByDestIP,
        portMapping: upnp || pmp || pcp,
        ipv6,
        shieldsUp: d.blocksIncomingConnections,
        endpoints,
        keyId: d.oauthClientId ?? null,
      };
    },
    async updateNodeClient(id) {
      try {
        // Headscale itself waits up to 10 seconds for the device.
        await http(`${base}/nodes/${id}/update-client`, {
          method: "POST",
          timeoutMs: 20_000,
        });
        return true;
      } catch (error) {
        if (
          !(error instanceof HeadscaleError) ||
          error.code !== "update_refused"
        )
          throw error;
        const { reason, clientError } = error.details ?? {};
        if (reason === "updatesNotAllowed") return false;
        const { t } = await getI18n();
        throw new HeadscaleError(
          reason === "notConnected"
            ? t("errors.deviceOffline")
            : reason === "timeout"
              ? t("errors.updateSlow")
              : typeof clientError === "string" && clientError
                ? t("errors.updateRejectedWhy", { reason: clientError })
                : t("errors.updateRejected"),
          error.status,
          error.code,
        );
      }
    },

    async sshRequest(authId) {
      const request = await http<HsSshRequest & { kind: string }>(
        `${base}/auth-requests/${encodeURIComponent(authId)}`,
      );
      if (request.kind === "registration")
        throw new HeadscaleError((await getI18n()).t("errors.notSsh"), 409);
      return { source: request.source, destination: request.destination };
    },
    async answerSsh(authId, allow) {
      const path = `/auth-requests/${encodeURIComponent(authId)}`;
      await send("POST", `${path}/${allow ? "approve" : "reject"}`);
    },

    async users() {
      const users = await all<V0User>("/users", "users");
      return users.map((u) => ({
        ...ref(u)!,
        email: u.email,
        provider:
          u.provider === "oidc" ? ("oidc" as const) : ("local" as const),
        providerId: u.providerId,
        avatar: u.profilePicUrl || null,
        created: u.created,
      }));
    },
    async createUser(input) {
      await send("POST", "/users", input);
    },
    async renameUser(id, name) {
      await send("PATCH", `/users/${id}`, { name });
    },
    async deleteUser(id) {
      await send("DELETE", `/users/${id}`);
    },

    async authKeys() {
      const keys = await all<
        Omit<HsAuthKey, "user" | "tags"> & { owner: V0Owner }
      >("/auth-keys", "authKeys");
      return keys
        .filter((k) => k.state !== "revoked")
        .map((k) => ({
          id: k.id,
          prefix: k.prefix,
          description: k.description,
          user: ref(k.owner.user),
          tags: k.owner.tags ?? [],
          reusable: k.reusable,
          ephemeral: k.ephemeral,
          used: k.used,
          created: time(k.created),
          expiry: time(k.expiry),
          state: k.state,
        }));
    },
    async createAuthKey({ tags, userId, ...input }) {
      const { id, key } = await send<{ id: string; key: string }>(
        "POST",
        "/auth-keys",
        { ...input, ...(tags?.length ? { tags } : { userId }) },
      );
      return { id, key };
    },
    async revokeAuthKey(id) {
      await send("DELETE", `/auth-keys/${id}`).catch((error: unknown) => {
        // Gone already, which older versions do not mind either.
        if (!(error instanceof HeadscaleError) || error.status !== 404)
          throw error;
      });
    },

    async apiKeys() {
      const keys = await all<HsApiKey>("/api-keys", "apiKeys");
      return keys
        .filter((k) => k.state !== "revoked")
        .map((k) => ({
          id: k.id,
          prefix: k.prefix,
          created: time(k.created),
          expiry: time(k.expiry),
          lastSeen: time(k.lastSeen),
          state: k.state,
        }));
    },
    async createApiKey(expiry) {
      const { key } = await send<{ key: string }>("POST", "/api-keys", {
        expiry,
      });
      return key;
    },
    async revokeApiKey({ id }) {
      await send("DELETE", `/api-keys/${id}`);
    },

    async oauthClients() {
      const clients = await all<HsOAuthClient>(
        "/oauth-clients",
        "oauthClients",
      );
      return clients
        .filter((c) => c.state !== "revoked")
        .map((c) => ({
          id: c.id,
          description: c.description,
          scopes: c.scopes,
          tags: c.tags,
          created: time(c.created),
          state: c.state,
        }));
    },
    async createOAuthClient(input) {
      return send<{ id: string; key: string }>("POST", "/oauth-clients", input);
    },
    async deleteOAuthClient(id) {
      await send("DELETE", `/oauth-clients/${id}`);
    },

    async policy() {
      const p = await http<{
        policy: string;
        updated: string | null;
        mode: "database" | "file";
      }>(base + "/policy");
      return {
        text: withoutTests(p.policy),
        updated: time(p.updated),
        mode: p.mode,
      };
    },
    checkPolicy: (text) => putPolicy(text, { dryRun: "true" }),
    setPolicy: (text) => putPolicy(text),
  };
}
