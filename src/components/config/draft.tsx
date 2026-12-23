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
import {
  defaultOf,
  OPTION,
  pathOf,
  type SectionId,
} from "~/lib/config/catalog";
import { roleCan, sectionCapability } from "~/lib/roles";
import { checkValue, type Changes } from "~/lib/config/document";
import type { Generation } from "~/lib/headscale-types";
import { api, type RouterOutputs } from "~/trpc/react";
import type { Loadable } from "../app/loaded";
import { useViewer } from "../app/viewer";

type ConfigState = RouterOutputs["config"]["get"];

type Draft = {
  state: ConfigState | undefined;
  /** Reading config.yaml: still running, done or failed. */
  query: Loadable<ConfigState>;
  generation: Generation;
  /** Whether the file as a whole can be changed: permissions and write access. */
  editable: boolean;
  /** The same for one section, which other roles may change as well. */
  mayEdit: (section: SectionId) => boolean;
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
export function DraftProvider({ children }: { children: React.ReactNode }) {
  const { role } = useViewer();
  const i18n = useI18n();
  const { data, error, dataUpdatedAt, refetch } = api.config.get.useQuery();
  const [changes, setChanges] = useState<Changes>({});
  const [problems, setProblems] = useState<Record<string, string>>({});
  const state = data;
  const generation = state?.generation ?? "0.30";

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
    const writable = state?.access.state === "ok" && !!state.file;
    const get = <T,>(key: string): T => {
      if (key in changes && changes[key] !== null) return changes[key] as T;
      const option = OPTION[key];
      if (key in changes || (removed && key.startsWith("oidc.")))
        return (option && defaultOf(option, generation)) as T;
      return values?.[key]?.value as T;
    };
    return {
      state,
      query: { data, error, dataUpdatedAt, refetch },
      generation,
      editable: writable && roleCan(role, "admin"),
      mayEdit: (section) =>
        writable && roleCan(role, sectionCapability(section)),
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
    problems,
    data,
    dataUpdatedAt,
    error,
    refetch,
    role,
    setMany,
    state,
    values,
  ]);

  return <Context.Provider value={value}>{children}</Context.Provider>;
}
