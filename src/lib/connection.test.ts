import { describe, expect, it } from "bun:test";

import { obstaclesOf } from "./connection";
import type { HsConnection } from "./headscale-types";

const connection = (over: Partial<HsConnection> = {}): HsConnection => ({
  udp: true,
  hardNat: false,
  portMapping: false,
  ipv6: false,
  shieldsUp: false,
  endpoints: ["192.168.178.23:41641"],
  keyId: null,
  ...over,
});

describe("obstaclesOf", () => {
  it("finds nothing behind an ordinary router", () => {
    expect(obstaclesOf(connection())).toEqual([]);
    expect(
      obstaclesOf(connection({ hardNat: true, portMapping: true })),
    ).toEqual([]);
  });

  it("names what is in the way", () => {
    expect(obstaclesOf(connection({ hardNat: true }))).toEqual(["nat"]);
    // Without UDP the kind of router no longer matters.
    expect(obstaclesOf(connection({ udp: false, hardNat: true }))).toEqual([
      "udp",
    ]);
    expect(obstaclesOf(connection({ shieldsUp: true, udp: false }))).toEqual([
      "shields",
      "udp",
    ]);
  });

  it("claims nothing about a device that has only just joined", () => {
    expect(obstaclesOf(connection({ udp: false, endpoints: [] }))).toBeNull();
  });
});
