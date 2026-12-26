import type { HsConnection } from "~/lib/headscale-types";

/** What gets in the way of reaching a device directly. */
export type Obstacle = "shields" | "udp" | "nat";

/** null: the device has not looked around in its network yet. */
export function obstaclesOf(connection: HsConnection): Obstacle[] | null {
  const { shieldsUp, endpoints, udp, hardNat, portMapping } = connection;
  // Even without UDP a device at least names its address in the local network.
  if (!udp && !endpoints.length) return shieldsUp ? ["shields"] : null;
  const found: Obstacle[] = [];
  if (shieldsUp) found.push("shields");
  if (!udp) found.push("udp");
  // A port that the router opens on request is the same for everyone.
  else if (hardNat && !portMapping) found.push("nat");
  return found;
}
