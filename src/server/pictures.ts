import "server-only";

import { createHash } from "node:crypto";

import { getSetting } from "~/server/settings";

/**
 * Looks up missing pictures at Gravatar by email address. Only if someone has
 * turned it on: the browser asks a third-party service for this.
 */
export async function pictures() {
  const gravatar = (await getSetting("gravatar")) ?? false;
  return (picture: string | null, email: string | null): string | null => {
    if (picture && /^https?:\/\//.test(picture)) return picture;
    if (!gravatar || !email) return null;
    const id = createHash("sha256")
      .update(email.trim().toLowerCase())
      .digest("hex");
    return `https://www.gravatar.com/avatar/${id}?s=200&d=identicon&r=g`;
  };
}
