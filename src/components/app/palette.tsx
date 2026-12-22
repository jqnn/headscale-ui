"use client";

import { Plus, Settings2 } from "lucide-react";
import { useRouter } from "next/navigation";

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
import { api } from "~/trpc/react";
import { useDraft } from "../config/draft";
import { NodeIcon } from "../nodes/node-icon";
import { Avatar } from "./avatar";
import { NAV, SETTINGS_PAGES } from "./nav";

/** Jedes Wort muss so vorkommen. Treffer am Wortanfang stehen oben. */
function match(value: string, search: string, keywords: string[] = []): number {
  const name = value.toLowerCase();
  const all = `${name} ${keywords.join(" ").toLowerCase()}`;
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.every((w) => all.includes(w))) return 0;
  const first = words[0] ?? "";
  return name.startsWith(first) ? 1 : name.includes(first) ? 0.7 : 0.4;
}

/** Suche über Geräte, Personen, Seiten und jede einzelne Einstellung. */
export function Palette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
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
      title="Suchen"
      description="Suche nach Geräten, Personen und Einstellungen"
      className="sm:max-w-xl"
    >
      <Command filter={match}>
        <CommandInput placeholder="Gerät, Person oder Einstellung" />
        <CommandList className="max-h-[24rem]">
          <CommandEmpty>Nichts gefunden.</CommandEmpty>
          <CommandGroup heading="Geräte">
            {nodes.data?.map((n) => (
              <CommandItem
                key={n.id}
                value={`${n.name} gerät-${n.id}`}
                keywords={[...n.addresses, ...n.tags, n.owner?.name ?? ""]}
                onSelect={() => go(`/geraete?geraet=${n.id}`)}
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
            <CommandItem
              value="Gerät hinzufügen"
              onSelect={() => go("/geraete?neu=1")}
            >
              <Plus />
              Gerät hinzufügen
            </CommandItem>
          </CommandGroup>
          <CommandGroup heading="Personen">
            {users.data?.map((u) => (
              <CommandItem
                key={u.id}
                value={`${personName(u)} person-${u.id}`}
                keywords={[u.name, u.email]}
                onSelect={() =>
                  go(`/geraete?suche=${encodeURIComponent(u.name)}`)
                }
              >
                <Avatar
                  name={personName(u)}
                  className="size-5 text-[0.6875rem]"
                />
                {personName(u)}
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Seiten">
            {NAV.map((page) => (
              <CommandItem
                key={page.href}
                value={page.label}
                onSelect={() => go(page.href)}
              >
                <page.icon />
                {page.label}
              </CommandItem>
            ))}
            {SETTINGS_PAGES.map((page) => (
              <CommandItem
                key={page.href}
                value={page.label}
                keywords={[page.hint]}
                onSelect={() => go(page.href)}
              >
                <Settings2 />
                {page.label}
              </CommandItem>
            ))}
          </CommandGroup>
          <CommandGroup heading="Einstellungen">
            {optionsFor(generation).map((o) => (
              <CommandItem
                key={o.key}
                value={`${o.label} ${o.key}`}
                onSelect={() =>
                  go(
                    o.section === "dns"
                      ? "/dns"
                      : `/einstellungen/${o.section}`,
                  )
                }
              >
                <Settings2 />
                <span className="truncate">{o.label}</span>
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
