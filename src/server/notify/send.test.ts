import { describe, expect, it } from "bun:test";

import { HIDDEN } from "~/lib/config/document";
import { masked, unmasked, type Channels } from "./send";

const saved: Channels = {
  ntfy: { server: "https://ntfy.heim.test", topic: "netz", token: "tk_1" },
  email: {
    host: "smtp.heim.test",
    port: 587,
    user: "mira",
    password: "geheim",
    from: "mira@heim.test",
    to: ["mira@heim.test"],
  },
};

describe("Saved secrets", () => {
  it("do not reach the browser", () => {
    const shown = masked(saved);
    expect(shown.ntfy?.token).toBe(HIDDEN);
    expect(shown.email?.password).toBe(HIDDEN);
    expect(masked({ ntfy: { ...saved.ntfy!, token: undefined } })).toEqual({
      ntfy: { ...saved.ntfy!, token: undefined },
    });
  });

  it("stay if something else changes", () => {
    const { ntfy, email } = masked(saved);
    expect(unmasked({ ntfy: { ...ntfy!, topic: "neu" } }, saved)).toEqual({
      ntfy: { ...saved.ntfy!, topic: "neu" },
    });
    expect(unmasked({ email: { ...email!, port: 465 } }, saved)).toEqual({
      email: { ...saved.email!, port: 465 },
    });
  });

  it("are never sent to another server", () => {
    const { ntfy, email } = masked(saved);
    const other = { server: "https://ntfy.example.com" };
    expect(
      unmasked({ ntfy: { ...ntfy!, ...other } }, saved).ntfy?.token,
    ).toBeUndefined();
    expect(
      unmasked({ email: { ...email!, host: "smtp.example.com" } }, saved).email
        ?.password,
    ).toBeUndefined();
  });
});
