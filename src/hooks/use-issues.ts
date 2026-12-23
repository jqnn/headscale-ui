"use client";

import { useMemo, useSyncExternalStore } from "react";

import { issuesOf } from "~/lib/attention";
import type { HsNode } from "~/lib/headscale-types";
import { api } from "~/trpc/react";

const STORE = "hs-ausgeblendet";
const listeners = new Set<() => void>();
/** Applies when the browser does not let us store anything. */
let memory = "[]";

function read(): string {
  try {
    return localStorage.getItem(STORE) ?? memory;
  } catch {
    return memory;
  }
}
function write(ids: string[]) {
  memory = JSON.stringify(ids);
  try {
    localStorage.setItem(STORE, memory);
  } catch {
    // Then it is only remembered until the page is reloaded.
  }
  listeners.forEach((notify) => notify());
}
function parse(text: string): string[] {
  try {
    const ids: unknown = JSON.parse(text);
    return Array.isArray(ids) ? ids.map(String) : [];
  } catch {
    return [];
  }
}
const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => void listeners.delete(notify);
};

/** Everything that needs a decision, without what was hidden in this browser. */
export function useIssues(nodes: HsNode[] | undefined) {
  const status = api.status.get.useQuery().data;
  // The server does not know what is hidden here, so it shows nothing at all.
  const stored = useSyncExternalStore(subscribe, read, () => null);
  return useMemo(() => {
    if (stored === null || !nodes) return { issues: [], hide: () => undefined };
    const hidden = parse(stored);
    const all = issuesOf(nodes, status);
    return {
      issues: all.filter((issue) => !hidden.includes(issue.id)),
      hide: (id: string) =>
        // Only remember what still exists, otherwise the list grows forever.
        write([...hidden.filter((h) => all.some((i) => i.id === h)), id]),
    };
  }, [nodes, status, stored]);
}
