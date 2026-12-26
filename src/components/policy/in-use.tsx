"use client";

import { Braces, ChevronRight, Network, Tag, Users } from "lucide-react";
import Link from "next/link";

import { useI18n } from "~/i18n";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import type { HsNode } from "~/lib/headscale-types";
import { tagName } from "~/lib/nodes";
import { listRules, type Rule, type Use } from "~/lib/policy/model";
import { Incomplete } from "../app/loaded";
import { NodeIcon } from "../nodes/node-icon";
import { BanSentence } from "./bans";
import { Sentence } from "./rules";
import { SshSentence } from "./ssh";
import { useNetworkQuery, usePolicy } from "./use-policy";

/** With more, a link to the filtered list of devices is of more help. */
const MAX_DEVICES = 10;
const ROW =
  "hover:bg-muted -mx-3 flex w-[calc(100%+1.5rem)] items-center gap-3 rounded-lg px-3 py-2.5 text-left";
const ICON = "text-muted-foreground size-5 shrink-0";

/** What keeps a group, tag or named address from being removed. */
export function InUse({
  title,
  uses,
  worn,
  onEdit,
  onClose,
}: {
  /** While it is not yet known whether it is in use at all. */
  title: string;
  uses: Use[];
  /** The tag and the devices that have it. undefined: not known yet. */
  worn?: { tag: string; nodes: HsNode[] | undefined };
  /** Opens entries that are on the same page. */
  onEdit: (use: Use) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { policy, endings, bans } = usePolicy();
  const network = useNetworkQuery();
  const nodes = worn?.nodes ?? [];
  const known = uses.length > 0 || nodes.length > 0;
  const rules = new Map(
    listRules(policy, endings).map((rule) => [rule.id, rule]),
  );
  const ssh = Array.isArray(policy.ssh) ? policy.ssh : [];

  const row = (use: Use) => {
    switch (use.kind) {
      case "rule": {
        const rule = rules.get(use.id);
        return rule && <RuleLink rule={rule} />;
      }
      case "ssh": {
        const rule = ssh[use.index];
        if (!rule) return null;
        return (
          <RowLink href={`/access?view=ssh&rule=${use.index}`}>
            <SshSentence rule={rule} until={endings.get(`ssh/${use.index}`)} />
          </RowLink>
        );
      }
      case "ban": {
        const ban = bans[use.index];
        return (
          ban && (
            <RowLink href={`/access?view=rules&ban=${use.index}`}>
              <BanSentence ban={ban} />
            </RowLink>
          )
        );
      }
      case "text":
        return (
          <RowLink href="/access?view=text">
            <Entry icon={Braces} title={use.key} text={t("groups.inText")} />
          </RowLink>
        );
      default:
        return (
          <button type="button" className={ROW} onClick={() => onEdit(use)}>
            {use.kind === "group" ? (
              <Entry
                icon={Users}
                title={t("groups.groupName", { name: use.key.slice(6) })}
                text={t("groups.asMember")}
              />
            ) : use.kind === "tag" ? (
              <Entry
                icon={Tag}
                title={t("groups.tagTitle", { name: tagName(use.key) })}
                text={t("groups.asOwner")}
              />
            ) : (
              <Entry
                icon={Network}
                title={use.kind === "exit" ? t("groups.exitNodes") : use.key}
                text={t("groups.auto")}
              />
            )}
            <Arrow />
          </button>
        );
    }
  };

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {known ? t("groups.inUseText") : t("groups.devicesNeeded")}
          </DialogDescription>
        </DialogHeader>
        {uses.length > 0 && (
          <Places title={t("groups.inRules")}>
            {uses.map((use) => (
              <li key={JSON.stringify(use)}>{row(use)}</li>
            ))}
          </Places>
        )}
        {worn && nodes.length > 0 && (
          <Places title={t("groups.onDevices")}>
            {nodes.slice(0, MAX_DEVICES).map((node) => (
              <li key={node.id}>
                <RowLink href={`/devices?device=${node.id}`}>
                  <span className="flex items-center gap-3">
                    <IconBox>
                      <NodeIcon node={node} className={ICON} />
                    </IconBox>
                    <Words
                      title={node.name}
                      text={node.tags.length === 1 && t("groups.onlyTag")}
                    />
                  </span>
                </RowLink>
              </li>
            ))}
            {nodes.length > MAX_DEVICES && (
              <li>
                <RowLink href={`/devices?tag=${encodeURIComponent(worn.tag)}`}>
                  {t("groups.allDevices", { n: nodes.length })}
                </RowLink>
              </li>
            )}
          </Places>
        )}
        {worn && !worn.nodes && (
          <Incomplete query={network} loading={t("network.loading")} />
        )}
        <DialogFooter showCloseButton />
      </DialogContent>
    </Dialog>
  );
}

function Places({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0">
      <h3 className="mb-1 font-semibold">{title}</h3>
      <ul className="divide-y">{children}</ul>
    </section>
  );
}

/** As wide as the icon of a rule, so that all texts line up. */
const IconBox = ({ children }: { children: React.ReactNode }) => (
  <span className="grid size-6 shrink-0 place-items-center">{children}</span>
);

const Arrow = () => (
  <ChevronRight
    aria-hidden
    className="text-muted-foreground ml-auto size-4 shrink-0"
  />
);

/** A rule that leads to where it can be changed. */
export function RuleLink({ rule }: { rule: Rule }) {
  return (
    <RowLink
      href={
        rule.simple ? `/access?view=rules&rule=${rule.id}` : "/access?view=text"
      }
    >
      <Sentence rule={rule} />
    </RowLink>
  );
}

function RowLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <Link href={href} className={ROW}>
      <span className="min-w-0 wrap-anywhere">{children}</span>
      <Arrow />
    </Link>
  );
}

function Entry({
  icon: Icon,
  ...words
}: {
  icon: typeof Tag;
  title: string;
  text: string;
}) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <IconBox>
        <Icon className={ICON} />
      </IconBox>
      <Words {...words} />
    </span>
  );
}

function Words({ title, text }: { title: string; text: string | false }) {
  return (
    <span className="min-w-0 wrap-anywhere">
      <span className="block font-medium">{title}</span>
      {text && (
        <span className="text-muted-foreground block text-sm">{text}</span>
      )}
    </span>
  );
}
