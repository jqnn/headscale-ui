"use client";

import { useMemo } from "react";
import { toast } from "sonner";

import { useI18n } from "~/i18n";
import type { HsNode, HsUser } from "~/lib/headscale-types";
import { defineTags, parsePolicy, setAt } from "~/lib/policy/model";
import { api } from "~/trpc/react";

const NO_NODES: HsNode[] = [];
const NO_USERS: HsUser[] = [];

export function useNetwork() {
  const nodes = api.nodes.list.useQuery().data ?? NO_NODES;
  const users = api.users.list.useQuery().data ?? NO_USERS;
  return useMemo(() => ({ nodes, users }), [nodes, users]);
}

export function usePolicy() {
  const { t } = useI18n();
  const utils = api.useUtils();
  const query = api.policy.get.useQuery();
  const saving = api.policy.save.useMutation();
  const text = query.data?.text ?? "";
  const save = async (next: string) => {
    // Der Stand kann neuer sein als beim letzten Zeichnen, etwa beim Rückgängigmachen.
    const previous = utils.policy.get.getData()?.text ?? text;
    await saving.mutateAsync({ text: next, previous });
    await utils.policy.get.invalidate();
  };
  const parsed = useMemo(() => parsePolicy(text), [text]);
  return {
    query,
    text,
    policy: parsed.policy,
    error: parsed.error,
    /** Regeln in einer Datei kann nur Headscale selbst lesen, nicht schreiben. */
    writable: query.data?.mode !== "file",
    saving: saving.isPending,
    save,
    /** Speichert und bietet an, es rückgängig zu machen. */
    commit: async (
      next: string,
      message: string,
      { verbatim = false } = {},
    ) => {
      const worn = utils.nodes.list.getData()?.flatMap((n) => n.tags) ?? [];
      await save(verbatim ? next : defineTags(next, [...new Set(worn)]));
      toast.success(message, {
        duration: 10_000,
        action: {
          label: t("policyText.undo"),
          onClick: () => void save(text || "{}").catch(() => undefined),
        },
      });
    },
  };
}

/** Bekannte Tags. Headscale nimmt nur Tags an, die in den Regeln stehen. */
export function useTags() {
  const { policy, text, writable, save } = usePolicy();
  const { nodes } = useNetwork();
  const defined = Object.keys(policy.tagOwners ?? {});
  return {
    known: [...new Set([...defined, ...nodes.flatMap((n) => n.tags)])].sort(),
    canCreate: writable,
    ensure: async (tags: string[]) => {
      const missing = tags.filter((t) => !defined.includes(t));
      if (!missing.length) return;
      let next = text;
      for (const tag of missing) next = setAt(next, ["tagOwners", tag], []);
      await save(next);
    },
  };
}
