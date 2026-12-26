"use client";

import { useMemo } from "react";
import { toast } from "sonner";

import { useI18n } from "~/i18n";
import type { HsNode, HsUser } from "~/lib/headscale-types";
import { bansOf } from "~/lib/policy/bans";
import { sourcesOf, type Known } from "~/lib/policy/sources";
import { endingsOf } from "~/lib/policy/endings";
import { defineTags, parsePolicy, setAt } from "~/lib/policy/model";
import { api } from "~/trpc/react";
import type { Loadable } from "../app/loaded";
import { useCan } from "../app/viewer";

const NO_NODES: HsNode[] = [];
const NO_USERS: HsUser[] = [];

export type Network = { nodes: HsNode[]; users: HsUser[] };

export function useNetwork(): Network {
  const nodes = api.nodes.list.useQuery().data ?? NO_NODES;
  const users = api.users.list.useQuery().data ?? NO_USERS;
  return useMemo(() => ({ nodes, users }), [nodes, users]);
}

/** The same, but it also says whether it is loaded or what went wrong. */
export function useNetworkQuery(): Loadable<Network> {
  const nodes = api.nodes.list.useQuery();
  const users = api.users.list.useQuery();
  const net = useNetwork();
  return {
    data: nodes.data && users.data ? net : undefined,
    error: nodes.error ?? users.error,
    dataUpdatedAt: Math.min(nodes.dataUpdatedAt, users.dataUpdatedAt),
    refetch: () => Promise.all([nodes.refetch(), users.refetch()]),
  };
}

export function usePolicy() {
  const { t } = useI18n();
  const utils = api.useUtils();
  const can = useCan();
  const query = api.policy.get.useQuery(undefined, { enabled: can("read") });
  const saving = api.policy.save.useMutation();
  const text = query.data?.text ?? "";
  const save = async (next: string, restored = false) => {
    // The state can be newer than at the last render, for example when undoing.
    const previous = utils.policy.get.getData()?.text ?? text;
    await saving.mutateAsync({ text: next, previous, restored });
    await utils.policy.get.invalidate();
  };
  const parsed = useMemo(() => parsePolicy(text), [text]);
  const endings = useMemo(() => endingsOf(text), [text]);
  const bans = useMemo(() => bansOf(text), [text]);
  const sources = useMemo(() => sourcesOf(text), [text]);
  return {
    query,
    text,
    policy: parsed.policy,
    /** When rules end on their own, by their id. */
    endings,
    /** What no rule may ever allow. */
    bans,
    /** Groups that follow one at the identity provider, by their key. */
    sources,
    error: parsed.error,
    /** Rules in a file can only be read by Headscale itself, not written. */
    writable: query.data?.mode !== "file",
    // Before the rules are loaded, saving would replace them with nothing.
    editable: !!query.data && query.data.mode !== "file" && can("policy"),
    saving: saving.isPending,
    save,
    /** Saves and offers to undo it. */
    commit: async (
      next: string,
      message: string,
      { verbatim = false, restored = false } = {},
    ) => {
      const worn = utils.nodes.list.getData()?.flatMap((n) => n.tags) ?? [];
      await save(
        verbatim ? next : defineTags(next, [...new Set(worn)]),
        restored,
      );
      toast.success(message, {
        duration: 10_000,
        action: {
          label: t("policyText.undo"),
          onClick: () => void save(text || "{}", true).catch(() => undefined),
        },
      });
    },
  };
}

const NOBODY: Known[] = [];

/** Whom the identity provider has named groups for, and which. */
export const useProviderGroups = () =>
  api.policy.provider.useQuery(undefined, { enabled: useCan()("policy") })
    .data ?? NOBODY;

/** Known tags. Headscale only accepts tags that are defined in the rules. */
export function useTags() {
  const { policy, text, editable, save } = usePolicy();
  const { nodes } = useNetwork();
  const defined = Object.keys(policy.tagOwners ?? {});
  return {
    known: [...new Set([...defined, ...nodes.flatMap((n) => n.tags)])].sort(),
    canCreate: editable,
    ensure: async (tags: string[]) => {
      const missing = tags.filter((t) => !defined.includes(t));
      if (!missing.length || !editable) return;
      let next = text;
      for (const tag of missing) next = setAt(next, ["tagOwners", tag], []);
      await save(next);
    },
  };
}
