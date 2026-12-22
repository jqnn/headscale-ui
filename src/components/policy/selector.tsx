"use client";

import {
  Asterisk,
  Check,
  Globe,
  Network,
  Tag,
  UserRound,
  Users,
} from "lucide-react";
import { useState } from "react";

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "~/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "~/components/ui/popover";
import { parsePrefix } from "~/lib/ip";
import { personName, tagName } from "~/lib/nodes";
import { selectorText, userSelector } from "~/lib/policy/describe";
import { Avatar } from "../app/avatar";
import { NodeIcon } from "../nodes/node-icon";
import { useNetwork, usePolicy, useTags } from "./use-policy";

/** Wo die Auswahl steht. Headscale lässt nicht überall alles zu. */
export type Side =
  "src" | "dst" | "ssh-src" | "ssh-dst" | "user" | "person" | "approver";

/** Symbol, an dem man sieht, ob Person, Gruppe, Tag oder Adresse gemeint ist. */
export function SelectorIcon({ selector }: { selector: string }) {
  const { users, nodes } = useNetwork();
  const node = nodes.find((n) => n.addresses.includes(selector));
  if (node)
    return (
      <NodeIcon node={node} className="text-muted-foreground size-4 shrink-0" />
    );
  if (selector.includes("@"))
    return (
      <Avatar
        name={selectorText(selector, users, "src")}
        className="size-5 text-[0.6875rem]"
      />
    );
  const Icon = selector.startsWith("group:")
    ? Users
    : selector.startsWith("tag:") || selector === "autogroup:tagged"
      ? Tag
      : selector === "autogroup:internet"
        ? Globe
        : selector === "*"
          ? Asterisk
          : selector.startsWith("autogroup:")
            ? UserRound
            : Network;
  return <Icon className="text-muted-foreground size-4 shrink-0" />;
}

export function useSelectorText(side: "src" | "dst") {
  const { users, nodes } = useNetwork();
  return (selector: string) =>
    nodes.find((n) => n.addresses.includes(selector))?.name ??
    selectorText(selector, users, side);
}

/** Sucht Personen, Gruppen, Tags und Adressen zum Eintragen in Regeln. */
export function SelectorPicker({
  side,
  chosen,
  onPick,
  children,
}: {
  side: Side;
  chosen: string[];
  onPick: (selector: string) => void;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const { users, nodes } = useNetwork();
  const { policy } = usePolicy();
  const { known } = useTags();
  const words = useSelectorText(side.endsWith("dst") ? "dst" : "src");
  const typed = search.trim();

  const pick = (selector: string) => {
    onPick(selector);
    setSearch("");
    setOpen(false);
  };
  const item = (selector: string, label: string, hint?: string) => (
    <CommandItem
      key={selector}
      value={`${label} ${selector}`}
      onSelect={() => pick(selector)}
    >
      <SelectorIcon selector={selector} />
      {label}
      {hint && <span className="text-muted-foreground">{hint}</span>}
      {chosen.includes(selector) && <Check className="ml-auto" />}
    </CommandItem>
  );

  const general: Record<Side, string[]> = {
    src: ["autogroup:member", "autogroup:tagged", "*"],
    dst: [
      "autogroup:self",
      "autogroup:tagged",
      "autogroup:member",
      "autogroup:internet",
      "*",
    ],
    "ssh-src": ["autogroup:member", "autogroup:tagged"],
    // autogroup:member nimmt nur 0.29 an, 0.30 startet damit nicht.
    "ssh-dst": ["autogroup:self", "autogroup:tagged"],
    user: [],
    person: ["autogroup:member"],
    approver: ["autogroup:member", "autogroup:tagged"],
  };
  const groups = ["ssh-dst", "user"].includes(side)
    ? []
    : Object.keys(policy.groups ?? {});
  const tags = side === "user" ? [] : known;
  const addresses = side === "src" || side === "dst";
  const hosts = addresses ? Object.entries(policy.hosts ?? {}) : [];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0">
        <Command>
          <CommandInput
            placeholder={addresses ? "Suchen oder IP eingeben" : "Suchen"}
            value={search}
            onValueChange={setSearch}
          />
          <CommandList>
            <CommandEmpty>
              {typed ? "Nichts gefunden." : "Noch nichts vorhanden."}
            </CommandEmpty>
            {general[side].length > 0 && (
              <CommandGroup heading="Allgemein">
                {general[side].map((s) => item(s, capital(words(s))))}
              </CommandGroup>
            )}
            {users.length > 0 && (
              <CommandGroup heading="Personen">
                {users.map((u) =>
                  item(userSelector(u), personName(u), u.email),
                )}
              </CommandGroup>
            )}
            {groups.length > 0 && (
              <CommandGroup heading="Gruppen">
                {groups.map((g) => item(g, g.replace(/^group:/, "")))}
              </CommandGroup>
            )}
            {tags.length > 0 && (
              <CommandGroup heading="Geräte mit Tag">
                {tags.map((t) => item(t, tagName(t)))}
              </CommandGroup>
            )}
            {addresses && nodes.length > 0 && (
              <CommandGroup heading="Einzelne Geräte">
                {nodes.map(
                  (n) => n.addresses[0] && item(n.addresses[0], n.name),
                )}
              </CommandGroup>
            )}
            {hosts.length > 0 && (
              <CommandGroup heading="Benannte Adressen">
                {hosts.map(([name, address]) =>
                  item(name, name, String(address)),
                )}
              </CommandGroup>
            )}
            {addresses && parsePrefix(typed) && (
              <CommandGroup heading="Adresse" forceMount>
                {item(typed, typed)}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
