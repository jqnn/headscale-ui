import { describe, expect, it } from "bun:test";
import { TRPCError } from "@trpc/server";

import { Explained } from "~/server/explained";
import { errorId } from "./error-id";

const internal = (cause?: Error) =>
  new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "x", cause });

describe("errorId", () => {
  it("gives unexpected errors one ID, the same for browser and log", () => {
    const error = internal(new Error("SQLITE_BUSY"));
    const id = errorId(error);
    expect(id).toMatch(/^[0-9a-f]{8}$/);
    expect(errorId(error)).toBe(id);
    expect(errorId(internal(new Error("SQLITE_BUSY")))).not.toBe(id);
  });

  it("leaves errors alone that already say what is wrong", () => {
    expect(errorId(internal(new Explained("Docker")))).toBeNull();
    expect(errorId(internal())).toBeNull();
    expect(
      errorId(new TRPCError({ code: "CONFLICT", cause: new Error("x") })),
    ).toBeNull();
  });
});
