import { describe, expect, it } from "bun:test";

import { de, en } from "~/test/setup";
import { explainFailure, markShown, wasShown } from "./failure";

const failed = (data?: { code?: string; errorId?: string }) => ({
  name: "TRPCClientError",
  message: "Failed to fetch",
  data,
});

describe("explainFailure", () => {
  it("does not show what the browser says about a lost connection", () => {
    expect(explainFailure(failed(), de).text).toBe(de.t("failure.offline"));
    expect(explainFailure(failed(), en).text).toBe(en.t("failure.offline"));
  });

  it("asks to sign in again when the session is over", () => {
    expect(explainFailure(failed({ code: "UNAUTHORIZED" }), de)).toEqual({
      text: de.t("failure.session"),
      id: null,
      signIn: true,
    });
  });

  it("passes on what the server explained, with the ID if there is one", () => {
    const error = {
      ...failed({ code: "INTERNAL_SERVER_ERROR", errorId: "1a2b3c4d" }),
      message: "Kaputt",
    };
    expect(explainFailure(error, de)).toEqual({
      text: "Kaputt",
      id: "1a2b3c4d",
      signIn: false,
    });
    expect(explainFailure(new Error("Selbst erklärt"), de).text).toBe(
      "Selbst erklärt",
    );
  });
});

describe("markShown", () => {
  it("remembers exactly this error", () => {
    const error = new Error("x");
    expect(wasShown(error)).toBe(false);
    markShown(error);
    expect(wasShown(error)).toBe(true);
    expect(wasShown(new Error("x"))).toBe(false);
    markShown("text");
    expect(wasShown("text")).toBe(false);
  });
});
