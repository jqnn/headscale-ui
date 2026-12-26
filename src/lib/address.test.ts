import { describe, expect, it } from "bun:test";

import { de } from "~/test/setup";
import { moveAddress, problemWithAddress, tidyAddress } from "./address";

describe("problemWithAddress", () => {
  const taken = new Map([
    ["100.64.0.2", "nas"],
    ["fd7a:115c:a1e0::2", "nas"],
  ]);
  const v4 = (address: string, range = "100.64.0.0/10") =>
    problemWithAddress(address, range, taken, de);
  const v6 = (address: string) =>
    problemWithAddress(address, "fd7a:115c:a1e0::/48", taken, de);

  it("accepts what is free", () => {
    expect(v4("100.64.0.77")).toBeNull();
    expect(v4("100.127.255.254")).toBeNull();
    expect(v6("fd7a:115c:a1e0::77")).toBeNull();
  });
  it("refuses what is no single address", () => {
    for (const text of ["", "nas", "100.64.0", "100.64.0.7/32", "100.64.0.256"])
      expect(v4(text), text).toBe("Das ist keine IP-Adresse.");
  });
  it("refuses addresses that Headscale does not give out", () => {
    for (const address of ["192.168.1.2", "100.128.0.1", "fd7a:115c:a1e0::3"])
      expect(v4(address), address).toContain("100.64.0.0/10");
    expect(v6("100.64.0.3")).toContain("fd7a:115c:a1e0::/48");
    for (const address of [
      "100.64.0.0",
      "100.127.255.255",
      "100.100.100.100",
      "100.115.92.0",
      "100.115.93.255",
    ])
      expect(v4(address), address).toContain("reserviert");
    for (const address of [
      "fd7a:115c:a1e0::",
      "fd7a:115c:a1e0::53",
      "fd7a:115c:a1e0:b1a::7",
    ])
      expect(v6(address), address).toContain("reserviert");
    expect(v4("100.64.0.255", "100.64.0.0/24")).toContain("reserviert");
  });
  it("says who has it already", () => {
    expect(v4("100.64.0.2")).toContain("nas");
    expect(v6("fd7a:115c:a1e0::2")).toContain("nas");
  });
});

it("writes addresses the way Headscale does", () => {
  expect(tidyAddress(" 100.64.0.7 ")).toBe("100.64.0.7");
  expect(tidyAddress("FD7A:115C:A1E0:0:0:0:0:7")).toBe("fd7a:115c:a1e0::7");
  expect(tidyAddress("nas")).toBe("nas");
});

describe("moveAddress", () => {
  it("changes the rules that are about this one device", () => {
    const rules = (a: string) => `{
  // headscale-ui: never {"src":["group:guests"],"dst":["${a}"]}
  "hosts": { "nas": "${a}/32", "office": "100.64.0.0/24" },
  "acls": [{ "src": ["${a}"], "dst": ["${a}:22,443", "nas:*"] }], // main
}`;
    expect(moveAddress(rules("100.64.0.2"), "100.64.0.2", "100.64.0.77")).toBe(
      rules("100.64.0.77"),
    );
  });
  it("leaves similar addresses and larger ranges alone", () => {
    const text = `["100.64.0.21", "1100.64.0.2", "100.64.0.2/24", "100.64.0.2/3"]`;
    expect(moveAddress(text, "100.64.0.2", "100.64.0.77")).toBe(text);
  });
  it("keeps the IPv4 forms with ports and as a range", () => {
    const rules = (a: string) => `["${a}", "${a}:22", "${a}/32"]`;
    expect(moveAddress(rules("100.64.0.1"), "100.64.0.1", "100.64.0.9")).toBe(
      rules("100.64.0.9"),
    );
  });
  it("knows how IPv6 addresses are written in rules", () => {
    const rules = (a: string) =>
      `{ "hosts": { "nas": "${a}/128" }, "acls": [{ "src": ["${a}", "[${a}]"], "dst": ["[${a}]:22", "[${a}]:80,443", "${a}:*"] }] }`;
    expect(moveAddress(rules("fd7a::2"), "fd7a::2", "fd7a:115c:a1e0::77")).toBe(
      rules("fd7a:115c:a1e0::77"),
    );
  });
  it("leaves longer IPv6 addresses of other devices alone", () => {
    const rules = (a: string) =>
      JSON.stringify({
        acls: [
          {
            action: "accept",
            src: [a, "fd7a:115c:a1e0::1234:5678"],
            dst: [
              "[fd7a:115c:a1e0::1234:5678]:22",
              "fd7a:115c:a1e0::1234:5678:22",
            ],
          },
        ],
      });
    expect(
      moveAddress(
        rules("fd7a:115c:a1e0::1234"),
        "fd7a:115c:a1e0::1234",
        "fd7a:115c:a1e0::99",
      ),
    ).toBe(rules("fd7a:115c:a1e0::99"));
  });
  it("reads a colon as ports only in ACL destinations", () => {
    const text = JSON.stringify({
      hosts: { other: "fd7a::2:5678" },
      groups: { "group:x": ["fd7a::2:5678"] },
      acls: [{ src: ["fd7a::2:5678"], dst: ["tag:web:*"] }],
      grants: [{ src: ["*"], dst: ["fd7a::2:5678"], ip: ["*"] }],
      tests: [{ src: "fd7a::2:5678", accept: ["tag:web:22"] }],
    });
    expect(moveAddress(text, "fd7a::2", "fd7a::77")).toBe(text);
  });
});
