import "server-only";

import type { Http } from "./http";

type Answer = { until: number; answer: Promise<unknown> };
const recent = new Map<string, Answer>();
/** For how long an answer may be passed on to others, in milliseconds. */
const SHARED = 1000;

export const forgetAnswers = () => recent.clear();

/**
 * With `shared`, whoever asks the same thing at almost the same time gets the
 * same answer, so that many open pages do not mean many requests. `id` keeps
 * connections apart.
 */
export function share(request: Http, id: string) {
  const direct: Http = async (path, options) => {
    try {
      return await request(path, options);
    } finally {
      // After a change nobody may get an answer from before it.
      if (options?.method) forgetAnswers();
    }
  };
  const shared: Http = <T>(
    path: string,
    options: Parameters<Http>[1] = {},
  ): Promise<T> => {
    if (options.method) return direct<T>(path, options);
    const key = JSON.stringify([id, path, options.query]);
    const known = recent.get(key);
    if (known && Date.now() < known.until) return known.answer as Promise<T>;
    const answer = direct<T>(path, options);
    const entry: Answer = { until: Infinity, answer };
    recent.set(key, entry);
    answer.then(
      () => (entry.until = Date.now() + SHARED),
      // An error only applies to those already waiting.
      () => recent.get(key) === entry && recent.delete(key),
    );
    return answer;
  };
  return { direct, shared };
}
