import { describe, expect, it } from "bun:test";

import { authIdFrom, joinCommand } from "./join";

describe("authIdFrom", () => {
  const id = "hskey-authreq-AbC_123-xyzxyzxyzxyz";
  it("findet den Schlüssel in Link, Befehl und roh", () => {
    expect(authIdFrom(`https://hs.example.com/register/${id}`)).toBe(id);
    expect(
      authIdFrom(`headscale auth register --auth-id ${id} --user mira`),
    ).toBe(id);
    expect(authIdFrom(` ${id}\n`)).toBe(id);
    expect(
      authIdFrom("https://hs.example.com/register/abcdefghijklmnopqrstuvwx"),
    ).toBe("abcdefghijklmnopqrstuvwx");
  });
  it("erfindet nichts", () => {
    expect(authIdFrom("laptop-mira")).toBeNull();
    expect(authIdFrom("https://hs.example.com/")).toBeNull();
  });
});

describe("joinCommand", () => {
  const base = {
    os: "linux" as const,
    hostname: "",
    exitNode: false,
    routes: [],
    ssh: false,
    acceptRoutes: false,
  };
  it("lässt Unnötiges weg", () => {
    expect(joinCommand(base, "https://hs.test", "k")).toBe(
      "sudo tailscale up --login-server=https://hs.test --auth-key=k",
    );
  });
  it("bietet SSH unter Windows nicht an", () => {
    expect(
      joinCommand(
        {
          ...base,
          os: "windows",
          ssh: true,
          routes: ["10.0.0.0/24"],
          exitNode: true,
        },
        "https://hs.test",
        "k",
      ),
    ).toBe(
      "tailscale up --login-server=https://hs.test --auth-key=k --advertise-routes=10.0.0.0/24 --advertise-exit-node",
    );
  });
});
