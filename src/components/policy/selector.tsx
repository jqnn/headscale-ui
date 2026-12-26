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

import { useI18n } from "~/i18n";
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
import { capital } from "~/lib/format";
import { parsePrefix } from "~/lib/ip";
import { personName, tagName } from "~/lib/nodes";
import { selectorText, userSelector } from "~/lib/policy/describe";
import { Avatar } from "../app/avatar";
import { Incomplete } from "../app/loaded";
import { NodeIcon } from "../nodes/node-icon";
import { useNetwork, useNetworkQuery, usePolicy, useTags } from "./use-policy";

/**
 * Where the selection is used. Headscale does not allow everything everywhere.
 */
export type Side =
  | "src"
  | "dst"
  | "ban-src"
  | "ban-dst"
  | "ssh-src"
  | "ssh-dst"
  | "user"
  | "person"
  | "approver";

/** Icon that shows whether a person, group, tag or address is meant. */
export function SelectorIcon({ selector }: { selector: string }) {
  const i18n = useI18n();
  const { users, nodes } = useNetwork();
  const node = nodes.find((n) => n.addresses.includes(selector));
  if (node)
    return (
      <NodeIcon node={node} className="text-muted-foreground size-4 shrink-0" />
    );
  if (selector.includes("@"))
    return (
      <Avatar
        name={selectorText(selector, users, "src", i18n)}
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
  const i18n = useI18n();
  const { users, nodes } = useNetwork();
  return (selector: string) =>
    nodes.find((n) => n.addresses.includes(selector))?.name ??
    selectorText(selector, users, side, i18n);
}

/** Finds people, groups, tags and addresses to enter into rules. */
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
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const { users, nodes } = useNetwork();
  const network = useNetworkQuery();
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
      <span className="truncate">{label}</span>
      {hint && (
        <span className="text-muted-foreground max-w-1/2 truncate">{hint}</span>
      )}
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
    "ban-src": ["autogroup:member", "autogroup:tagged"],
    "ban-dst": ["autogroup:member", "autogroup:tagged"],
    "ssh-src": ["autogroup:member", "autogroup:tagged"],
    // Only 0.29 accepts autogroup:member; 0.30 does not start with it.
    "ssh-dst": ["autogroup:self", "autogroup:tagged"],
    user: [],
    person: ["autogroup:member"],
    approver: ["autogroup:member", "autogroup:tagged"],
  };
  const groups = ["ssh-dst", "user"].includes(side)
    ? []
    : Object.keys(policy.groups ?? {});
  const tags = side === "user" ? [] : known;
  const addresses = ["src", "dst", "ban-src", "ban-dst"].includes(side);
  const hosts = addresses ? Object.entries(policy.hosts ?? {}) : [];

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0">
        <Command>
          <CommandInput
            placeholder={
              addresses ? t("selector.searchIp") : t("common.search")
            }
            value={search}
            onValueChange={setSearch}
          />
          <CommandList>
            <CommandEmpty>
              {typed
                ? t("common.nothingFor", { search: typed })
                : network.data && t("selector.empty")}
            </CommandEmpty>
            {general[side].length > 0 && (
              <CommandGroup heading={t("selector.general")}>
                {general[side].map((s) => item(s, capital(words(s))))}
              </CommandGroup>
            )}
            {users.length > 0 && (
              <CommandGroup heading={t("nav.people")}>
                {users.map((u) =>
                  item(userSelector(u), personName(u), u.email),
                )}
              </CommandGroup>
            )}
            {groups.length > 0 && (
              <CommandGroup heading={t("groups.title")}>
                {groups.map((g) => item(g, g.replace(/^group:/, "")))}
              </CommandGroup>
            )}
            {tags.length > 0 && (
              <CommandGroup heading={t("selector.tagged")}>
                {tags.map((tag) => item(tag, tagName(tag)))}
              </CommandGroup>
            )}
            {addresses && nodes.length > 0 && (
              <CommandGroup heading={t("selector.single")}>
                {nodes.map(
                  (n) => n.addresses[0] && item(n.addresses[0], n.name),
                )}
              </CommandGroup>
            )}
            {hosts.length > 0 && (
              <CommandGroup heading={t("groups.hosts")}>
                {hosts.map(([name, address]) =>
                  item(name, name, String(address)),
                )}
              </CommandGroup>
            )}
            {addresses && parsePrefix(typed) && (
              <CommandGroup heading={t("selector.address")} forceMount>
                {item(typed, typed)}
              </CommandGroup>
            )}
          </CommandList>
          <Incomplete query={network} loading={t("network.loading")} />
        </Command>
      </PopoverContent>
    </Popover>
  );
}
