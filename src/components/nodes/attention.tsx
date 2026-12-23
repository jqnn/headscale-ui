"use client";

import {
  ClockAlert,
  KeyRound,
  Route,
  ShieldQuestion,
  TriangleAlert,
  X,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { useIssues } from "~/hooks/use-issues";
import type { Issue } from "~/lib/attention";
import { inDays } from "~/lib/format";
import type { HsNode } from "~/lib/headscale-types";
import type { Capability } from "~/lib/roles";
import { api } from "~/trpc/react";
import { useCan } from "../app/viewer";

type Item = {
  icon: React.ReactNode;
  text: React.ReactNode;
  needs?: Capability;
  action?: { label: string; run: () => Promise<unknown> };
};

/** Everything that needs a decision right now. Invisible otherwise. */
export function Attention({ nodes }: { nodes: HsNode[] }) {
  const { t, listing, ago } = useI18n();
  const can = useCan();
  const utils = api.useUtils();
  const status = api.status.get.useQuery().data;
  const { issues, hide } = useIssues(nodes);
  const refresh = () => utils.nodes.list.invalidate();
  const setRoutes = api.nodes.setRoutes.useMutation({ onSuccess: refresh });
  const setExpiry = api.nodes.setExpiry.useMutation({ onSuccess: refresh });
  const approve = api.nodes.approve.useMutation({ onSuccess: refresh });
  const renew = api.keys.renewOwn.useMutation({
    onSuccess: () => utils.status.get.invalidate(),
  });
  const [busy, setBusy] = useState<string | null>(null);

  const itemFor = (issue: Issue): Item => {
    if (issue.kind === "warning")
      return { icon: <TriangleAlert />, text: issue.message };
    if (issue.kind === "key")
      return {
        needs: "admin",
        icon: <KeyRound />,
        text: t("attention.keyExpires", { when: ago(issue.expiry) }),
        action: status?.keyFromEnv
          ? undefined
          : { label: t("attention.renew"), run: () => renew.mutateAsync() },
      };
    const { node } = issue;
    const target = { id: node.id, name: node.name };
    const name = () => (
      <strong className="font-semibold wrap-anywhere">{node.name}</strong>
    );
    const share = (routes: string[]) => ({
      label: t("common.allow"),
      run: () =>
        setRoutes.mutateAsync({
          node: target,
          routes: [...node.enabledRoutes, ...routes],
        }),
    });
    switch (issue.kind) {
      case "approve":
        return {
          needs: "devices",
          icon: <ShieldQuestion />,
          text: t.rich("attention.wantsIn", { name }),
          action: {
            label: t("attention.approve"),
            run: () => approve.mutateAsync({ node: target }),
          },
        };
      case "routes":
        return {
          icon: <Route />,
          text: t.rich("attention.wantsShare", {
            name,
            n: issue.routes.length,
            routes: listing(issue.routes),
          }),
          action: share(issue.routes),
        };
      case "exit":
        return {
          icon: <Route />,
          text: t.rich("attention.wantsExit", { name }),
          action: share(["0.0.0.0/0", "::/0"]),
        };
      case "expiry":
        return {
          needs: "devices",
          icon: <ClockAlert />,
          text: node.expired
            ? t.rich("attention.expired", { name })
            : t.rich("attention.expires", { name, when: ago(issue.expiry) }),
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
        };
    }
  };

  if (!issues.length) return null;
  return (
    <ul
      aria-label={t("attention.label")}
      className="bg-highlight divide-highlight-border mb-8 divide-y rounded-xl px-5 py-1"
    >
      {issues.map((issue) => {
        const item = itemFor(issue);
        return (
          <li
            key={issue.id}
            className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3"
          >
            <span className="text-primary [&_svg]:size-5">{item.icon}</span>
            <span className="min-w-0 flex-1 basis-52">{item.text}</span>
            <span className="flex items-center gap-1 max-sm:w-full max-sm:pl-9">
              {item.action && can(item.needs ?? "routes") && (
                <Button
                  variant="outline"
                  busy={busy === issue.id}
                  disabled={busy !== null && busy !== issue.id}
                  onClick={async () => {
                    setBusy(issue.id);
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
                onClick={() => hide(issue.id)}
              >
                <X />
              </Button>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
