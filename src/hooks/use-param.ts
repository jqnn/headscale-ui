"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";

/**
 * Ein Wert in der Adresszeile, damit Links und "Zurück" funktionieren.
 * Läuft über die History, nicht über den Router: Der Server muss dafür nichts tun.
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
