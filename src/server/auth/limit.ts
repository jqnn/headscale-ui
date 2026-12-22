import "server-only";

const attempts = new Map<string, { count: number; until: number }>();
const WINDOW = 10 * 60_000;

/**
 * Bremst das Durchprobieren von Passwörtern. Gezählt wird je Konto statt je
 * Adresse, weil die Adresse hinter einem Proxy fälschbar wäre.
 */
export function limited(key: string, max = 10): boolean {
  const entry = attempts.get(key);
  return !!entry && entry.until > Date.now() && entry.count >= max;
}

export function recordFailure(key: string) {
  const now = Date.now();
  if (attempts.size > 5000)
    for (const [k, v] of attempts) if (v.until <= now) attempts.delete(k);
  const entry = attempts.get(key);
  if (entry && entry.until > now) entry.count++;
  else attempts.set(key, { count: 1, until: now + WINDOW });
}

export const clearFailures = (key: string) => attempts.delete(key);
