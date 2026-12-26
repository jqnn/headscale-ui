import { describe, expect, it } from "bun:test";

import { isLocalHost } from "./ip";

describe("isLocalHost", () => {
  it("recognizes addresses that nobody reaches from outside", () => {
    for (const host of [
      "localhost",
      "nas",
      "nas.local",
      "ui.home.arpa",
      "127.0.0.1",
      "192.168.178.20",
      "10.1.2.3",
      "100.64.0.4",
      "[::1]",
      "fd7a:115c:a1e0::1",
      "::ffff:192.168.1.2",
    ])
      expect(isLocalHost(host), host).toBe(true);
  });
  it("leaves public ones alone", () => {
    for (const host of ["vpn.example.com", "9.9.9.9", "2620:fe::fe"])
      expect(isLocalHost(host), host).toBe(false);
  });
});
