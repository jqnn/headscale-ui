import "server-only";

import { readdir, readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { parseDocument } from "yaml";

/**
 * Headscale runs in the same pod. With shareProcessNamespace its processes are
 * visible here; if one is ended, Kubernetes starts it again.
 */
export async function findHeadscale(proc = "/proc"): Promise<number | null> {
  for (const entry of await readdir(/* turbopackIgnore: true */ proc)) {
    if (!/^\d+$/.test(entry)) continue;
    const args = await readFile(join(proc, entry, "cmdline"), "utf8")
      .then((text) => text.split("\0"))
      // The process has ended in the meantime.
      .catch((): string[] => []);
    if (basename(args[0] ?? "") === "headscale" && args.includes("serve"))
      return Number(entry);
  }
  return null;
}

/** Where its commands reach the running Headscale, as config.yaml has it. */
export function socketIn(config: string): string {
  const path: unknown = parseDocument(config).get("unix_socket");
  return typeof path === "string" && path
    ? path
    : "/var/run/headscale/headscale.sock";
}
