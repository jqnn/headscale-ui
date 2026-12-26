import { describe, expect, it } from "bun:test";

import { authIdFrom, joinCommand, platformOf } from "./join";

describe("authIdFrom", () => {
  const id = "hskey-authreq-AbC_123-xyzxyzxyzxyz";
  it("finds the key in a link, a command and on its own", () => {
    expect(authIdFrom(`https://hs.example.com/register/${id}`)).toBe(id);
    expect(
      authIdFrom(`headscale auth register --auth-id ${id} --user mira`),
    ).toBe(id);
    expect(authIdFrom(` ${id}\n`)).toBe(id);
    expect(
      authIdFrom("https://hs.example.com/register/abcdefghijklmnopqrstuvwx"),
    ).toBe("abcdefghijklmnopqrstuvwx");
  });
  it("does not make anything up", () => {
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
  it("leaves out what is unnecessary", () => {
    expect(joinCommand(base, "https://hs.test", "k")).toBe(
      "sudo tailscale up --login-server=https://hs.test --auth-key=k",
    );
  });
  it("names the whole path on a Mac, where the app hides the command", () => {
    expect(joinCommand({ ...base, os: "macos" }, "https://hs.test", "k")).toBe(
      "/Applications/Tailscale.app/Contents/MacOS/Tailscale up --login-server=https://hs.test --auth-key=k",
    );
  });
  it("does not offer SSH on Windows", () => {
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

describe("platformOf", () => {
  const mac =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.5 Safari/605.1.15";
  it("tells the devices apart", () => {
    const phone =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1";
    expect(platformOf(phone, 5)).toBe("ios");
    expect(
      platformOf("Mozilla/5.0 (Linux; Android 15; Pixel 9) Chrome/138", 5),
    ).toBe("android");
    expect(
      platformOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/138", 10),
    ).toBe("windows");
    expect(platformOf(mac, 0)).toBe("macos");
    expect(platformOf("Mozilla/5.0 (X11; Linux x86_64) Firefox/140", 0)).toBe(
      "linux",
    );
  });
  it("recognizes an iPad that claims to be a Mac", () => {
    expect(platformOf(mac, 5)).toBe("ios");
  });
});
