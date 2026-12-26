import { mock } from "bun:test";

import type { HeadscaleClient } from "~/server/headscale";
import { HeadscaleError } from "~/server/headscale/http";

/**
 * Has the code under test talk to this one instead of a real Headscale. All
 * test files share their modules, so they must all replace the same exports.
 */
export const mockHeadscale = (client: Partial<HeadscaleClient>) =>
  mock.module("~/server/headscale", () => ({
    headscale: () => Promise.resolve(client),
    HeadscaleError,
  }));
