type Answer = Pick<Response, "ok"> & { json: () => Promise<unknown> };

/** Enough for everything that is asked for again and again. */
const LIMIT = 20;
const answers = new Map<string, { tag: string; json: unknown }>();

/**
 * Pages ask for the same thing every few seconds. The server gets to know what
 * is already here and only answers in full if something has changed. This stays
 * in memory, because device lists do not belong in the cache on the disk.
 */
export async function fetchChanged(
  url: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Answer> {
  if (init.method !== "GET") return fetch(url, init);
  const key = url instanceof Request ? url.url : url.toString();
  const known = answers.get(key);
  const headers = new Headers(init.headers);
  if (known) headers.set("If-None-Match", known.tag);
  const response = await fetch(url, { ...init, headers });
  if (known && response.status === 304)
    return { ok: true, json: () => Promise.resolve(known.json) };

  const tag = response.headers.get("ETag");
  if (!tag || response.status !== 200) return response;
  const json: unknown = await response.json();
  answers.delete(key);
  answers.set(key, { tag, json });
  if (answers.size > LIMIT) answers.delete(answers.keys().next().value!);
  return { ok: true, json: () => Promise.resolve(json) };
}
