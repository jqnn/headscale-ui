const KNOWN: [RegExp, (token: string) => string][] = [
  [
    /multiple users found: token "([^"]+)"/,
    (t) =>
      `„${t}“ passt auf mehrere Personen. Benenne eine davon um, oder nimm in der Regel ihre E-Mail-Adresse.`,
  ],
  [
    /user not found: token "([^"]+)"/,
    (t) => `Die Person „${t}“ gibt es nicht.`,
  ],
  [
    /tag not (?:found|defined in policy): "?(tag:[^"\s]+)"?/,
    (t) => `Der Tag „${t}“ steht nicht unter tagOwners.`,
  ],
  [
    /group not (?:found|defined in policy): "?(group:[^"\s]+)"?/,
    (t) => `Die Gruppe „${t}“ steht nicht unter groups.`,
  ],
];

/** Übersetzt, woran Regeln am häufigsten scheitern. Sonst bleibt der Text. */
export function explainPolicyError(message: string): string {
  for (const [pattern, say] of KNOWN) {
    const token = pattern.exec(message)?.[1];
    if (token) return say(token);
  }
  return message.replace(
    /^((setting policy|parsing policy|validating policy user references): )+/,
    "",
  );
}
