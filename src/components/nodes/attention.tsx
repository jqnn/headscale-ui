"use client";

import {
  ClockAlert,
  KeyRound,
  Route,
  ShieldQuestion,
  TriangleAlert,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "~/components/ui/button";
import { ago, daysUntil, inDays, listing } from "~/lib/format";
import type { HsNode } from "~/lib/headscale-types";
import { exitPending, pendingSubnets } from "~/lib/nodes";
import { api } from "~/trpc/react";
import { useDraft } from "../config/draft";

type Item = {
  id: string;
  icon: React.ReactNode;
  text: React.ReactNode;
  action?: { label: string; run: () => Promise<unknown> };
};

const STORE = "hs-ausgeblendet";

/** Alles, was gerade eine Entscheidung braucht. Sonst unsichtbar. */
export function Attention({ nodes }: { nodes: HsNode[] }) {
  const { isAdmin } = useDraft();
  const utils = api.useUtils();
  const status = api.status.get.useQuery().data;
  const refresh = () => utils.nodes.list.invalidate();
  const setRoutes = api.nodes.setRoutes.useMutation({ onSuccess: refresh });
  const setExpiry = api.nodes.setExpiry.useMutation({ onSuccess: refresh });
  const approve = api.nodes.approve.useMutation({ onSuccess: refresh });
  const renew = api.keys.renewOwn.useMutation({
    onSuccess: () => utils.status.get.invalidate(),
  });
  const [hidden, setHidden] = useState<string[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    try {
      setHidden(JSON.parse(localStorage.getItem(STORE) ?? "[]") as string[]);
    } catch {
      setHidden([]);
    }
  }, []);
  if (hidden === null) return null;

  const items: Item[] = [];
  for (const node of nodes) {
    const target = { id: node.id, name: node.name };
    const name = <strong className="font-semibold">{node.name}</strong>;
    if (!node.approved)
      items.push({
        id: `approve/${node.id}`,
        icon: <ShieldQuestion />,
        text: <>{name} möchte ins Netz</>,
        action: {
          label: "Zulassen",
          run: () => approve.mutateAsync({ node: target }),
        },
      });
    const routes = pendingSubnets(node);
    if (routes.length)
      items.push({
        id: `routes/${node.id}/${routes.join(",")}`,
        icon: <Route />,
        text: (
          <>
            {name} möchte {routes.length === 1 ? "das Netz" : "die Netze"}{" "}
            {listing(routes)} freigeben
          </>
        ),
        action: {
          label: "Erlauben",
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
        text: (
          <>{name} möchte Exit-Node sein und Internetverkehr weiterleiten</>
        ),
        action: {
          label: "Erlauben",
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
        icon: <ClockAlert />,
        text: node.expired ? (
          <>Die Anmeldung von {name} ist abgelaufen</>
        ) : (
          <>
            {name} muss sich {ago(node.expiry)} neu anmelden
          </>
        ),
        action: node.expired
          ? undefined
          : {
              label: "Verlängern",
              run: async () => {
                await setExpiry.mutateAsync({
                  node: target,
                  expiry: inDays(180),
                });
                toast.success(
                  `${node.name} bleibt weitere 180 Tage angemeldet.`,
                );
              },
            },
      });
  }
  if (status?.online) {
    if (status.keyExpiry && daysUntil(status.keyExpiry) <= 21)
      items.push({
        id: `key/${status.keyExpiry}`,
        icon: <KeyRound />,
        text: (
          <>
            Der API-Schlüssel dieser Oberfläche läuft {ago(status.keyExpiry)} ab
          </>
        ),
        action: status.keyFromEnv
          ? undefined
          : { label: "Erneuern", run: () => renew.mutateAsync() },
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
    // Nur merken, was es noch gibt, sonst wächst die Liste ewig.
    const next = [...hidden.filter((h) => items.some((i) => i.id === h)), id];
    setHidden(next);
    localStorage.setItem(STORE, JSON.stringify(next));
  };

  return (
    <ul
      aria-label="Braucht eine Entscheidung"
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
            {isAdmin && item.action && (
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
              aria-label="Hinweis ausblenden"
              title="Ausblenden"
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
