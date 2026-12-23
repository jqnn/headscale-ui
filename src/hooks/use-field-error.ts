"use client";

import { useState } from "react";

/**
 * Decides when a problem with an input is shown: never while someone is still
 * typing, but as soon as they leave the field. A problem that is already
 * visible disappears the moment it is fixed.
 */
export function useFieldError(problem: string | null) {
  const [typing, setTyping] = useState(false);
  return {
    error: typing ? null : problem,
    /** For the input itself. */
    on: {
      onInput: () => {
        if (!problem) setTyping(true);
      },
      onBlur: () => setTyping(false),
      onKeyDown: (event: React.KeyboardEvent) => {
        if (event.key === "Enter") setTyping(false);
      },
    },
  };
}
