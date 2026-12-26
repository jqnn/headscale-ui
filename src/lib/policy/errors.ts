import type { I18n } from "~/i18n";

const KNOWN = {
  ambiguousUser: /multiple users found: token "([^"]+)"/,
  unknownUser: /user not found: token "([^"]+)"/,
  unknownTag:
    /(?:tag not (?:found|defined in policy):|unknown tag) "?(tag:[^"\s]+)"?/,
  unknownGroup:
    /(?:group not (?:found|defined in policy):|unknown group) "?(group:[^"\s]+)"?/,
};

/**
 * Translates the most common reasons why rules fail. Otherwise the text stays.
 */
export function explainPolicyError(message: string, { t }: I18n): string {
  const [, src, dst, wanted] =
    /^(\S+) -> (\S+): expected (DENIED|ALLOWED)/m.exec(message) ?? [];
  if (src && dst)
    return t(
      wanted === "DENIED"
        ? "policyErrors.testDenied"
        : "policyErrors.testAllowed",
      { src, dst },
    );
  for (const [id, pattern] of Object.entries(KNOWN)) {
    const token = pattern.exec(message)?.[1];
    if (token) return t(`policyErrors.${id as keyof typeof KNOWN}`, { token });
  }
  return message.replace(
    /^((setting policy|parsing policy|validating policy user references): )+/,
    "",
  );
}
