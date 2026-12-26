import "server-only";

import { http } from "./http";

let asked: { url: string; at: number; version: Promise<string> } | undefined;

/** Requests that arrive at the same time share one answer. */
export function fetchVersion(url: string): Promise<string> {
  if (asked?.url === url && Date.now() - asked.at < 1000) return asked.version;
  const version = http(url)<{ version: string }>("/version", {
    timeoutMs: 4000,
  }).then((answer) => answer.version);
  const request = { url, at: Date.now(), version };
  asked = request;
  // An error only applies to those already waiting.
  version.catch(() => {
    if (asked === request) asked = undefined;
  });
  return version;
}

export function forgetVersion() {
  asked = undefined;
}
