"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";

/**
 * A value in the address bar, so that links and "Back" work. Uses the History
 * API instead of the router: the server has nothing to do for it.
 */
export function useParam(name: string) {
  const value = useSearchParams().get(name);
  const set = useCallback(
    (next: string | null) => {
      const url = new URL(window.location.href);
      if (next === null || next === "") url.searchParams.delete(name);
      else url.searchParams.set(name, next);
      window.history.replaceState(null, "", url);
    },
    [name],
  );
  return [value, set] as const;
}
