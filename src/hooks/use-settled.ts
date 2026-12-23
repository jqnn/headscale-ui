"use client";

import { useEffect, useRef, useState } from "react";

/** Most answers arrive sooner than this, and then nobody sees a placeholder. */
export const PATIENCE = 500;
/** Once it is visible it stays for a moment, otherwise it only flickers. */
export const VISIBLE = 200;

/** How much longer a placeholder has to stay after `elapsed` milliseconds. */
export const holdFor = (elapsed: number) =>
  elapsed < PATIENCE ? 0 : Math.max(0, PATIENCE + VISIBLE - elapsed);

/**
 * Whether the placeholder is still in place. The class `appear-late` hides it
 * for the first moments; this keeps it from disappearing right after that.
 */
export function useSettled(pending: boolean): boolean {
  const [held, setHeld] = useState(pending);
  const since = useRef(0);
  if (pending && !held) setHeld(true);
  useEffect(() => {
    if (pending) {
      since.current = Date.now();
      return;
    }
    if (!held) return;
    const timer = setTimeout(
      () => setHeld(false),
      holdFor(Date.now() - since.current),
    );
    return () => clearTimeout(timer);
  }, [pending, held]);
  return pending || held;
}
