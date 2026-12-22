"use client";

import { createContext, useContext } from "react";

import { roleCan, type Capability } from "~/lib/roles";
import type { Viewer } from "~/server/auth/session";

const Context = createContext<Viewer | null>(null);

export const ViewerProvider = Context.Provider;

export function useViewer(): Viewer {
  const viewer = useContext(Context);
  if (!viewer) throw new Error("useViewer needs a ViewerProvider");
  return viewer;
}

/** What the signed-in account may do. The server still checks it itself. */
export function useCan() {
  const { role } = useViewer();
  return (capability: Capability) => roleCan(role, capability);
}
