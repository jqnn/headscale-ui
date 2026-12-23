"use client";

/**
 * Place for page content that is still streaming in from the server.
 *
 * It must not sit directly inside an HTML element: if it arrives while React is
 * hydrating, React starts that element again but has already moved on in the
 * page, reports a mismatch (error #418) and throws away the server's HTML. A
 * component in between is started again correctly.
 */
export function Outlet({ children }: { children: React.ReactNode }) {
  return children;
}
