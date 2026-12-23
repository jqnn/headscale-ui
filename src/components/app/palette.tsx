"use client";

import { Plus, Settings2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useI18n } from "~/i18n";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "~/components/ui/command";
import { personName, tagName } from "~/lib/nodes";
import { optionsFor } from "~/lib/config/catalog";
import { labelOf } from "~/lib/config/text";
import { Button } from "~/components/ui/button";
import { useDraft } from "../config/draft";
import { NodeIcon } from "../nodes/node-icon";
import { useNetworkQuery } from "../policy/use-policy";
import { Avatar } from "./avatar";
import { Incomplete } from "./loaded";
import { mayOpen, NAV, SETTINGS_PAGES } from "./nav";
import { useCan } from "./viewer";

/**
 * Every word must occur as typed. Matches at the start of a word come first.
 */
function match(value: string, search: string, keywords: string[] = []): number {
  const name = value.toLowerCase();
  const all = `${name} ${keywords.join(" ").toLowerCase()}`;
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.every((w) => all.includes(w))) return 0;
  const first = words[0] ?? "";
  return name.startsWith(first) ? 1 : name.includes(first) ? 0.7 : 0.4;
}

/** Search across devices, people, pages and every single setting. */
export function Palette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useI18n();
  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("common.search")}
      description={t("palette.description")}
      className="sm:max-w-xl"
    >
      <Results onClose={() => onOpenChange(false)} />
    </CommandDialog>
  );
}

function Results({ onClose }: { onClose: () => void }) {
  const i18n = useI18n();
  const { t } = i18n;
  const router = useRouter();
  const can = useCan();
  const { generation } = useDraft();
  const network = useNetworkQuery();
  const { nodes, users } = network.data ?? { nodes: [], users: [] };
  const [search, setSearch] = useState("");
  const go = (href: string) => {
    onClose();
    router.push(href);
  };

  return (
    <Command filter={match}>
      <CommandInput
        placeholder={t("palette.placeholder")}
        value={search}
        onValueChange={setSearch}
      />
      <CommandList className="max-h-[24rem]">
        <CommandEmpty className="space-y-3 px-4 py-6 text-center">
          <p className="line-clamp-2 wrap-anywhere">
            {t("common.nothingFor", { search: search.trim() })}
          </p>
          <Button variant="outline" onClick={() => setSearch("")}>
            {t("common.clearSearch")}
          </Button>
        </CommandEmpty>
        <CommandGroup heading={t("nav.devices")}>
          {nodes.map((n) => (
            <CommandItem
              key={n.id}
              value={`${n.name} device-${n.id}`}
              keywords={[...n.addresses, ...n.tags, n.owner?.name ?? ""]}
              onSelect={() => go(`/devices?device=${n.id}`)}
            >
              <NodeIcon node={n} />
              <span className="truncate">{n.name}</span>
              <span className="text-muted-foreground ml-auto max-w-1/3 shrink-0 truncate">
                {n.owner ? personName(n.owner) : n.tags.map(tagName).join(", ")}
              </span>
            </CommandItem>
          ))}
          {can("devices") && (
            <CommandItem
              value={t("devices.add")}
              onSelect={() => go("/devices?new=1")}
            >
              <Plus />
              {t("devices.add")}
            </CommandItem>
          )}
        </CommandGroup>
        <CommandGroup heading={t("nav.people")}>
          {users.map((u) => (
            <CommandItem
              key={u.id}
              value={`${personName(u)} person-${u.id}`}
              keywords={[u.name, u.email]}
              onSelect={() => go(`/devices?person=${u.id}`)}
            >
              <Avatar
                name={personName(u)}
                src={u.avatar}
                className="size-5 text-[0.6875rem]"
              />
              <span className="truncate">{personName(u)}</span>
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading={t("palette.pages")}>
          {NAV.map((page) => (
            <CommandItem
              key={page.href}
              value={t(page.label)}
              onSelect={() => go(page.href)}
            >
              <page.icon />
              {t(page.label)}
            </CommandItem>
          ))}
          {SETTINGS_PAGES.filter((page) => mayOpen(page.href, can)).map(
            (page) => (
              <CommandItem
                key={page.href}
                value={t(page.label)}
                keywords={[t(page.hint)]}
                onSelect={() => go(page.href)}
              >
                <Settings2 />
                {t(page.label)}
              </CommandItem>
            ),
          )}
        </CommandGroup>
        <CommandGroup heading={t("nav.settings")}>
          {optionsFor(generation).map((o) => (
            <CommandItem
              key={o.key}
              value={`${labelOf(o.key, i18n)} ${o.key}`}
              onSelect={() =>
                go(o.section === "dns" ? "/dns" : `/settings/${o.section}`)
              }
            >
              <Settings2 />
              <span className="truncate">{labelOf(o.key, i18n)}</span>
              <span className="text-muted-foreground ml-auto truncate font-mono text-xs">
                {o.key}
              </span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
      <Incomplete query={network} loading={t("network.loading")} />
    </Command>
  );
}
