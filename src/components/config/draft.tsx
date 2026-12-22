"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import { useI18n } from "~/i18n";
import { defaultOf, OPTION, pathOf } from "~/lib/config/catalog";
import { checkValue, type Changes } from "~/lib/config/document";
import type { Generation } from "~/lib/headscale-types";
import { api, type RouterOutputs } from "~/trpc/react";

type ConfigState = RouterOutputs["config"]["get"];

type Draft = {
  state: ConfigState | undefined;
  error: string | null;
  generation: Generation;
  /**
   * May anyone change something here? Not with read access or an account
   * without permissions.
   */
  editable: boolean;
  isAdmin: boolean;
  changes: Changes;
  /** Does the running version know this setting? */
  supports: (key: string) => boolean;
  get: <T>(key: string) => T;
  isSet: (key: string) => boolean;
  isChanged: (key: string) => boolean;
  set: (key: string, value: unknown) => void;
  setMany: (changes: Changes) => void;
  /** Reverts pending changes to `prefix` and everything below it. */
  reset: (prefix: string) => void;
  problem: (key: string) => string | null;
  setServerProblems: (problems: Record<string, string>) => void;
  discard: () => void;
};

const Context = createContext<Draft | null>(null);

export const useDraft = () => {
  const draft = useContext(Context);
  if (!draft) throw new Error("useDraft needs a DraftProvider");
  return draft;
};

const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

/**
 * Collects changes to config.yaml across all pages. Every time they are applied
 * Headscale restarts, so they go out together.
 */
export function DraftProvider({
  isAdmin,
  children,
}: {
  isAdmin: boolean;
  children: React.ReactNode;
}) {
  const i18n = useI18n();
  const query = api.config.get.useQuery();
  const [changes, setChanges] = useState<Changes>({});
  const [problems, setProblems] = useState<Record<string, string>>({});
  const state = query.data;
  const generation = state?.generation ?? "0.29";

  const values = state?.file?.values;
  const setMany = useCallback(
    (next: Changes) => {
      setChanges((old) => {
        const merged = { ...old };
        for (const [key, value] of Object.entries(next)) {
          const entry = values?.[key];
          const unchanged =
            value === null ? entry?.set === false : same(value, entry?.value);
          if (unchanged) delete merged[key];
          else merged[key] = value;
        }
        return merged;
      });
      setProblems((old) =>
        Object.fromEntries(
          Object.entries(old).filter(([key]) => !(key in next)),
        ),
      );
    },
    [values],
  );

  const pending = Object.keys(changes).length > 0;
  useEffect(() => {
    if (!pending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending]);

  const value = useMemo((): Draft => {
    const removed = "oidc" in changes;
    const get = <T,>(key: string): T => {
      if (key in changes && changes[key] !== null) return changes[key] as T;
      const option = OPTION[key];
      if (key in changes || (removed && key.startsWith("oidc.")))
        return (option && defaultOf(option, generation)) as T;
      return values?.[key]?.value as T;
    };
    return {
      state,
      error: query.error?.message ?? null,
      generation,
      isAdmin,
      editable: isAdmin && state?.access.state === "ok" && !!state.file,
      changes,
      supports: (key) => {
        const option = OPTION[key];
        return !!option && pathOf(option, generation) !== null;
      },
      get,
      isSet: (key) => values?.[key]?.set ?? false,
      isChanged: (key) => key in changes,
      set: (key, next) => setMany({ [key]: next }),
      setMany,
      reset: (prefix) =>
        setChanges((old) =>
          Object.fromEntries(
            Object.entries(old).filter(
              ([key]) => key !== prefix && !key.startsWith(`${prefix}.`),
            ),
          ),
        ),
      problem: (key) =>
        (key in changes ? checkValue(key, changes[key], i18n) : null) ??
        problems[key] ??
        state?.file?.problems.find((p) => p.key === key && !(key in changes))
          ?.message ??
        null,
      setServerProblems: setProblems,
      discard: () => {
        setChanges({});
        setProblems({});
      },
    };
  }, [
    changes,
    generation,
    i18n,
    isAdmin,
    problems,
    query.error,
    setMany,
    state,
    values,
  ]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}
