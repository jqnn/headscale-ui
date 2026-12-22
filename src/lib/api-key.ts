/**
 * Headscale 0.29 shows "hskey-api-<prefix>-***", newer versions only the
 * prefix.
 */
export function barePrefix(shown: string): string {
  return shown.replace(/^hskey-api-/, "").replace(/-?\*+$/, "");
}

/** Whether a key shown in shortened form is the one the interface uses. */
export function isOurs(shown: string, key: string | undefined): boolean {
  const prefix = barePrefix(shown);
  return (
    !!key &&
    prefix.length >= 6 &&
    key.replace(/^hskey-api-/, "").startsWith(prefix)
  );
}
