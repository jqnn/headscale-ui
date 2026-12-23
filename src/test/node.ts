import type { HsNode } from "~/lib/headscale-types";

/** A device where nothing is unusual; tests change what they are about. */
export const node = (name: string, over: Partial<HsNode> = {}): HsNode => ({
  id: name,
  name,
  hostname: name,
  nodeKey: "",
  machineKey: "",
  addresses: [],
  online: false,
  lastSeen: null,
  created: "2026-12-01T10:00:00Z",
  expiry: null,
  expired: false,
  owner: null,
  tags: [],
  advertisedRoutes: [],
  enabledRoutes: [],
  registerMethod: "cli",
  os: null,
  clientVersion: null,
  updateAvailable: false,
  ephemeral: null,
  approved: true,
  ...over,
});
