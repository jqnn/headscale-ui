import "server-only";

import { randomUUID } from "node:crypto";
import type { TRPCError } from "@trpc/server";

import { Explained } from "~/server/explained";

const ids = new WeakMap<TRPCError, string>();

/**
 * ID for errors nobody expected, so that a message in the browser can be found
 * in the log. null: the text already says what is wrong.
 */
export function errorId(error: TRPCError): string | null {
  const { cause } = error;
  if (
    error.code !== "INTERNAL_SERVER_ERROR" ||
    !cause ||
    cause instanceof Explained
  )
    return null;
  const id = ids.get(error) ?? randomUUID().slice(0, 8);
  ids.set(error, id);
  return id;
}
