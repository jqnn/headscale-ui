"use client";

import {
  ClockAlert,
  KeyRound,
  Route,
  ShieldQuestion,
  TriangleAlert,
  X,
} from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { toast } from "sonner";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { daysUntil, inDays } from "~/lib/format";
import type { HsNode } from "~/lib/headscale-types";
import type { Capability } from "~/lib/roles";
import { exitPending, pendingSubnets } from "~/lib/nodes";
import { api } from "~/trpc/react";
import { useCan } from "../app/viewer";

type Item = {
  id: string;
  icon: React.ReactNode;
  text: React.ReactNode;
  needs?: Capability;
  action?: { label: string; run: () => Promise<unknown> };
};

const STORE = "hs-ausgeblendet";

function readHidden(): string[] {
  try {
    return JSON.parse(localStorage.getItem(STORE) ?? "[]") as string[];
  } catch {
    return [];
  }
}

/** The server does not know what is hidden in this browser. */
const useInBrowser = () =>
  useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  );

/** Everything that needs a decision right now. Invisible otherwise. */
export function Attention({ nodes }: { nodes: HsNode[] }) {
  const { t, listing, ago } = useI18n();
  const can = useCan();
  const utils = api.useUtils();
  const status = api.status.get.useQuery().data;
  const refresh = () => utils.nodes.list.invalidate();
  const setRoutes = api.nodes.setRoutes.useMutation({ onSuccess: refresh });
  const setExpiry = api.nodes.setExpiry.useMutation({ onSuccess: refresh });
  const approve = api.nodes.approve.useMutation({ onSuccess: refresh });
  const renew = api.keys.renewOwn.useMutation({
    onSuccess: () => utils.status.get.invalidate(),
  });
  const inBrowser = useInBrowser();
  const [hidden, setHidden] = useState(readHidden);
  const [busy, setBusy] = useState<string | null>(null);
  if (!inBrowser) return null;

  const items: Item[] = [];
  for (const node of nodes) {
    const target = { id: node.id, name: node.name };
    const name = <strong className="font-semibold">{node.name}</strong>;
    if (!node.approved)
      items.push({
        id: `approve/${node.id}`,
        needs: "devices",
        icon: <ShieldQuestion />,
        text: t.rich("attention.wantsIn", { name: () => name }),
        action: {
          label: t("attention.approve"),
          run: () => approve.mutateAsync({ node: target }),
        },
      });
    const routes = pendingSubnets(node);
    if (routes.length)
      items.push({
        id: `routes/${node.id}/${routes.join(",")}`,
        icon: <Route />,
        text: t.rich("attention.wantsShare", {
          name: () => name,
          n: routes.length,
          routes: listing(routes),
        }),
        action: {
          label: t("common.allow"),
          run: () =>
            setRoutes.mutateAsync({
              node: target,
              routes: [...node.enabledRoutes, ...routes],
            }),
        },
      });
    if (exitPending(node))
      items.push({
        id: `exit/${node.id}`,
        icon: <Route />,
        text: t.rich("attention.wantsExit", { name: () => name }),
        action: {
          label: t("common.allow"),
          run: () =>
            setRoutes.mutateAsync({
              node: target,
              routes: [...node.enabledRoutes, "0.0.0.0/0", "::/0"],
            }),
        },
      });
    if (node.expiry && !node.tags.length && daysUntil(node.expiry) <= 14)
      items.push({
        id: `expiry/${node.id}/${node.expiry}`,
        needs: "devices",
        icon: <ClockAlert />,
        text: node.expired
          ? t.rich("attention.expired", { name: () => name })
          : t.rich("attention.expires", {
              name: () => name,
              when: ago(node.expiry),
            }),
        action: node.expired
          ? undefined
          : {
              label: t("attention.extend"),
              run: async () => {
                await setExpiry.mutateAsync({
                  node: target,
                  expiry: inDays(180),
                });
                toast.success(t("attention.extended", { name: node.name }));
              },
            },
      });
  }
  if (status?.online) {
    if (status.keyExpiry && daysUntil(status.keyExpiry) <= 21)
      items.push({
        id: `key/${status.keyExpiry}`,
        needs: "admin",
        icon: <KeyRound />,
        text: t("attention.keyExpires", { when: ago(status.keyExpiry) }),
        action: status.keyFromEnv
          ? undefined
          : { label: t("attention.renew"), run: () => renew.mutateAsync() },
      });
    for (const warning of status.health.warnings)
      items.push({
        id: `health/${warning.code}`,
        icon: <TriangleAlert />,
        text: warning.message,
      });
  }

  const shown = items.filter((i) => !hidden.includes(i.id));
  if (!shown.length) return null;
  const hide = (id: string) => {
    // Only remember what still exists, otherwise the list grows forever.
    const next = [...hidden.filter((h) => items.some((i) => i.id === h)), id];
    setHidden(next);
    localStorage.setItem(STORE, JSON.stringify(next));
  };

  return (
    <ul
      aria-label={t("attention.label")}
      className="bg-highlight divide-highlight-border mb-8 divide-y rounded-xl px-5 py-1"
    >
      {shown.map((item) => (
        <li
          key={item.id}
          className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3"
        >
          <span className="text-primary [&_svg]:size-5">{item.icon}</span>
          <span className="min-w-0 flex-1 basis-52">{item.text}</span>
          <span className="flex items-center gap-1 max-sm:w-full max-sm:pl-9">
            {item.action && can(item.needs ?? "routes") && (
              <Button
                variant="outline"
                disabled={busy !== null}
                onClick={async () => {
                  setBusy(item.id);
                  await item.action!.run().catch(() => undefined);
                  setBusy(null);
                }}
              >
                {item.action.label}
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              aria-label={t("attention.hideHint")}
              title={t("attention.hide")}
              className="text-muted-foreground hover:bg-highlight-border"
              onClick={() => hide(item.id)}
            >
              <X />
            </Button>
          </span>
        </li>
      ))}
    </ul>
  );
}
