"use client";

import { Ban as BanIcon, Plus } from "lucide-react";
import { useMemo, useState } from "react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { brokenBans, setBans, type Ban } from "~/lib/policy/bans";
import { listRules, type Rule } from "~/lib/policy/model";
import { FormDialog } from "../app/form-dialog";
import { Notice, Section } from "../app/page";
import { RemoveRule } from "./remove-rule";
import { isMany, Names } from "./rules";
import { SelectorList } from "./selector-list";
import { useNetwork, usePolicy } from "./use-policy";

const ROW =
  "-mx-3 block w-[calc(100%+1.5rem)] rounded-lg px-3 py-3.5 text-left";

/** What no rule may ever allow, whoever changes them. */
export function Bans({
  editable,
  linked,
  onRule,
}: {
  editable: boolean;
  /** Index of the ban that a link is about. */
  linked: number | null;
  onRule: (rule: Rule) => void;
}) {
  const { t } = useI18n();
  const { policy, bans } = usePolicy();
  const net = useNetwork();
  const broken = useMemo(
    () => brokenBans(policy, bans, net),
    [policy, bans, net],
  );
  const [editing, setEditing] = useState<number | "new" | null>(
    editable && linked !== null && bans[linked] ? linked : null,
  );
  return (
    <Section
      className="mt-10"
      title={t("bans.title")}
      description={t("bans.text")}
      action={
        editable && (
          <Button variant="outline" onClick={() => setEditing("new")}>
            <Plus />
            {t("bans.add")}
          </Button>
        )
      }
    >
      {bans.length === 0 && (
        <p className="text-muted-foreground">{t("common.noneYet")}</p>
      )}
      <ul className="divide-y">
        {bans.map((ban, index) => (
          <li key={JSON.stringify(ban)}>
            <button
              type="button"
              disabled={!editable}
              className={`enabled:hover:bg-muted ${ROW}`}
              onClick={() => setEditing(index)}
            >
              <BanSentence ban={ban} />
              {broken[index] && (
                <span className="text-destructive mt-0.5 block pl-9 text-sm">
                  {t("bans.broken", {
                    from: broken[index].from.name,
                    to: broken[index].to,
                  })}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      {editing !== null && (
        <BanEditor
          index={editing === "new" ? null : editing}
          onRule={(rule) => {
            setEditing(null);
            onRule(rule);
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </Section>
  );
}

export function BanSentence({ ban }: { ban: Ban }) {
  const { t } = useI18n();
  return (
    <span className="flex items-start gap-3">
      <span className="grid size-6 shrink-0 place-items-center">
        <BanIcon className="text-muted-foreground size-4" />
      </span>
      <span className="min-w-0 wrap-anywhere">
        {t.rich("bans.sentence", {
          many: String(isMany(ban.src)),
          src: () => <Names selectors={ban.src} side="src" />,
          dst: () => <Names selectors={ban.dst} side="dst" />,
        })}
      </span>
    </span>
  );
}

function BanEditor({
  index,
  onRule,
  onClose,
}: {
  /** null: a new one */
  index: number | null;
  onRule: (rule: Rule) => void;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { policy, text, endings, bans, commit } = usePolicy();
  const net = useNetwork();
  const old = index === null ? undefined : bans[index];
  const [src, setSrc] = useState(old?.src ?? []);
  const [dst, setDst] = useState(old?.dst ?? []);
  const ban = { src, dst };
  const valid = src.length > 0 && dst.length > 0;
  const next = valid
    ? setBans(
        text,
        index === null
          ? [...bans, ban]
          : bans.map((b, i) => (i === index ? ban : b)),
      )
    : text;
  const way = valid ? brokenBans(policy, [ban], net)[0] : null;
  const cause =
    way && listRules(policy, endings).find((rule) => rule.id === way.rule);
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl"
      title={index === null ? t("bans.add") : t("bans.change")}
      submit={index === null ? t("bans.confirm") : t("common.save")}
      disabled={!valid || next === text || !!way}
      onSubmit={() =>
        commit(next, index === null ? t("bans.added") : t("bans.changed"))
      }
    >
      <div className="space-y-2">
        <p className="font-medium">{t("rules.whoAsk")}</p>
        <SelectorList
          label={t("rules.who")}
          side="ban-src"
          value={src}
          onChange={setSrc}
          add={src.length ? t("rules.more") : t("common.select")}
        />
      </div>
      <div className="space-y-2">
        <p className="font-medium">{t("bans.whatAsk")}</p>
        <SelectorList
          label={t("bans.what")}
          side="ban-dst"
          value={dst}
          onChange={setDst}
          add={dst.length ? t("rules.more") : t("common.select")}
        />
      </div>
      {way && (
        <Notice
          tone="warning"
          action={
            cause?.simple && (
              <Button
                type="button"
                variant="outline"
                onClick={() => onRule(cause)}
              >
                {t("bans.toRule")}
              </Button>
            )
          }
        >
          <p className="font-semibold">
            {t("bans.allowed", { from: way.from.name, to: way.to })}
          </p>
          <p className="text-sm">
            {way.rule ? t("bans.fixFirst") : t("bans.open")}
          </p>
        </Notice>
      )}
      {index !== null && (
        <RemoveRule
          label={t("bans.remove")}
          next={(text) =>
            setBans(
              text,
              bans.filter((_, i) => i !== index),
            )
          }
          message={t("bans.removed")}
          onRemoved={onClose}
        />
      )}
    </FormDialog>
  );
}
