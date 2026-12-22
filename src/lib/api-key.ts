/** Headscale 0.29 zeigt "hskey-api-<Präfix>-***", neuere Fassungen nur das Präfix. */
export function barePrefix(shown: string): string {
  return shown.replace(/^hskey-api-/, "").replace(/-?\*+$/, "");
}

/** Ob ein gekürzt angezeigter Schlüssel der ist, den die Oberfläche benutzt. */
export function isOurs(shown: string, key: string | undefined): boolean {
  const prefix = barePrefix(shown);
  return (
    !!key &&
    prefix.length >= 6 &&
    key.replace(/^hskey-api-/, "").startsWith(prefix)
  );
}
