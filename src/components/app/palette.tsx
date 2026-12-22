"use client";

import { Plus, Settings2 } from "lucide-react";
import { useRouter } from "next/navigation";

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
import { api } from "~/trpc/react";
import { useDraft } from "../config/draft";
import { NodeIcon } from "../nodes/node-icon";
import { Avatar } from "./avatar";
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
  const i18n = useI18n();
  const { t } = i18n;
  const router = useRouter();
  const can = useCan();
  const { generation } = useDraft();
  const nodes = api.nodes.list.useQuery(undefined, { enabled: open });
  const users = api.users.list.useQuery(undefined, { enabled: open });
  const go = (href: string) => {
    onOpenChange(false);
    router.push(href);
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t("common.search")}
      description={t("palette.description")}
      className="sm:max-w-xl"
    >
      <Command filter={match}>
        <CommandInput placeholder={t("palette.placeholder")} />
        <CommandList className="max-h-[24rem]">
          <CommandEmpty>{t("common.nothingFound")}</CommandEmpty>
          <CommandGroup heading={t("nav.devices")}>
            {nodes.data?.map((n) => (
              <CommandItem
                key={n.id}
                value={`${n.name} device-${n.id}`}
                keywords={[...n.addresses, ...n.tags, n.owner?.name ?? ""]}
                onSelect={() => go(`/devices?device=${n.id}`)}
              >
                <NodeIcon node={n} />
                {n.name}
                <span className="text-muted-foreground ml-auto">
                  {n.owner
                    ? personName(n.owner)
                    : n.tags.map(tagName).join(", ")}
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
            {users.data?.map((u) => (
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
                {personName(u)}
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
      </Command>
    </CommandDialog>
  );
}
