import "server-only";

import { getI18n } from "~/i18n/server";

export class HeadscaleError extends Error {
  constructor(
    message: string,
    /** 0: nicht erreichbar */
    readonly status: number,
    readonly code?: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "HeadscaleError";
  }
}

type Options = {
  method?: string;
  body?: unknown;
  rawBody?: { type: string; text: string };
  query?: Record<string, string | undefined>;
  timeoutMs?: number;
};

export type Http = <T>(path: string, options?: Options) => Promise<T>;

export function http(baseUrl: string, apiKey?: string): Http {
  return async <T>(path: string, options: Options = {}) => {
    const url = new URL(baseUrl.replace(/\/+$/, "") + path);
    for (const [k, v] of Object.entries(options.query ?? {}))
      if (v !== undefined) url.searchParams.set(k, v);

    let response: Response;
    try {
      response = await fetch(url, {
        method: options.method ?? "GET",
        headers: {
          ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
          ...(options.rawBody
            ? { "Content-Type": options.rawBody.type }
            : options.body !== undefined
              ? { "Content-Type": "application/json" }
              : {}),
        },
        body:
          options.rawBody?.text ??
          (options.body !== undefined
            ? JSON.stringify(options.body)
            : undefined),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(options.timeoutMs ?? 10_000),
      });
    } catch {
      throw new HeadscaleError(
        (await getI18n()).t("errors.noAnswer", { url: baseUrl }),
        0,
      );
    }

    const text = await response.text();
    let json: unknown;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      json = undefined;
    }

    if (!response.ok) {
      const problem = json as
        | {
            message?: string;
            detail?: string;
            code?: unknown;
            details?: Record<string, unknown>;
            errors?: { message: string }[];
          }
        | undefined;
      if (response.status === 401)
        throw new HeadscaleError(
          (await getI18n()).t("errors.keyRejected"),
          401,
        );
      const extra = problem?.errors?.map((e) => e.message).join("; ");
      throw new HeadscaleError(
        [problem?.detail ?? problem?.message ?? text.slice(0, 300), extra]
          .filter(Boolean)
          .join(": ") ||
          (await getI18n()).t("errors.status", { status: response.status }),
        response.status,
        typeof problem?.code === "string" ? problem.code : undefined,
        problem?.details,
      );
    }
    return json as T;
  };
}

/** v1 schreibt "nicht gesetzt" mal als null, mal als Jahr 1. */
export function time(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) || date.getUTCFullYear() < 1971
    ? null
    : date.toISOString();
}

export const isPast = (iso: string | null) =>
  iso !== null && new Date(iso).getTime() <= Date.now();
