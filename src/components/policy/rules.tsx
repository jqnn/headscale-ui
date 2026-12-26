"use client";

import { Plus } from "lucide-react";
import { Fragment, useState } from "react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { useParam } from "~/hooks/use-param";
import { capital } from "~/lib/format";
import { tagName } from "~/lib/nodes";
import { portsText, protoName } from "~/lib/policy/describe";
import { listRules, setAt, type Rule } from "~/lib/policy/model";
import { FormDialog } from "../app/form-dialog";
import { Bans } from "./bans";
import { Effect } from "./effect";
import { RuleEditor } from "./rule-editor";
import { RuleList } from "./rule-list";
import { SelectorIcon, useSelectorText } from "./selector";
import { Ending } from "./until";
import { usePolicy } from "./use-policy";

const TEMPLATES = [
  {
    id: "home",
    title: "rules.templates.home",
    text: "rules.templates.homeText",
    rules: [
      {
        action: "accept",
        src: ["autogroup:member"],
        dst: ["autogroup:self:*", "autogroup:tagged:*"],
      },
      {
        action: "accept",
        src: ["autogroup:member"],
        dst: ["autogroup:internet:*"],
      },
    ],
  },
  {
    id: "strict",
    title: "rules.templates.strict",
    text: "rules.templates.strictText",
    rules: [
      {
        action: "accept",
        src: ["autogroup:member"],
        dst: ["autogroup:self:*"],
      },
    ],
  },
] as const;

export function Rules({
  editable,
  onText,
}: {
  editable: boolean;
  onText: () => void;
}) {
  const { t } = useI18n();
  const { policy, text, endings, bans, commit } = usePolicy();
  const [template, setTemplate] = useState<(typeof TEMPLATES)[number] | null>(
    null,
  );
  const rules = listRules(policy, endings);
  // Links to a single rule open it.
  const [linked, setLinked] = useParam("rule");
  const [ban] = useParam("ban");
  const [editing, setEditing] = useState<Rule | "new" | null>(
    () => (editable && rules.find((r) => r.id === linked && r.simple)) || null,
  );
  const open = policy.acls === undefined && policy.grants === undefined;
  const templated = template ? setAt(text, ["acls"], template.rules) : text;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-[60ch] flex-1 basis-72">
          {open
            ? t("rules.open")
            : rules.length
              ? t("rules.closed")
              : t("rules.locked")}
        </p>
        {editable && (
          <Button onClick={() => setEditing("new")}>
            <Plus />
            {t("rules.allow")}
          </Button>
        )}
      </div>

      {(["acls", "grants"] as const).map((kind) => {
        const own = rules.filter((rule) => rule.kind === kind);
        return (
          own.length > 0 && (
            <RuleList
              key={kind}
              kind={kind}
              text={text}
              rules={own}
              editable={editable}
              onOpen={(rule) => (rule.simple ? setEditing(rule) : onText())}
            >
              {(rule) => <Sentence rule={rule} />}
            </RuleList>
          )
        );
      })}
      {editable && rules.length > 1 && (
        <p className="text-muted-foreground mt-3 max-w-[60ch] text-sm">
          {t("rules.order")}
          {rules[0]!.kind !== rules.at(-1)!.kind && ` ${t("rules.separate")}`}
        </p>
      )}

      {editable && rules.length === 0 && (
        <section className="mt-8">
          <h2 className="text-[1.0625rem] font-semibold">
            {t("rules.orTemplate")}
          </h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {TEMPLATES.map((item) => (
              <li key={item.id} className="flex flex-col rounded-xl border p-5">
                <h3 className="font-semibold">{t(item.title)}</h3>
                <p className="text-muted-foreground mt-1 mb-4 flex-1">
                  {t(item.text)}
                </p>
                <Button
                  variant="outline"
                  className="self-start"
                  onClick={() => setTemplate(item)}
                >
                  {t("rules.use")}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Without rules everything is allowed, so there is nothing to ban yet. */}
      {(bans.length > 0 || (editable && !open)) && (
        <Bans
          editable={editable}
          linked={ban === null ? null : Number(ban)}
          onRule={setEditing}
        />
      )}

      {editing && (
        <RuleEditor
          rule={editing === "new" ? null : editing}
          onClose={() => {
            setEditing(null);
            setLinked(null);
          }}
        />
      )}
      {template && (
        <FormDialog
          open
          onOpenChange={() => setTemplate(null)}
          title={t(template.title)}
          description={t(template.text)}
          submit={t("rules.use")}
          className="sm:max-w-xl"
          onSubmit={() => commit(templated, t("rules.active"))}
        >
          <Effect next={templated} />
        </FormDialog>
      )}
    </>
  );
}

export const isMany = (selectors: string[]) =>
  selectors.length > 1 || /^(\*|autogroup:|tag:)/.test(selectors[0] ?? "");

export function Names({
  selectors,
  side,
}: {
  selectors: string[];
  side: "src" | "dst";
}) {
  const { t, listParts } = useI18n();
  const words = useSelectorText(side);
  return listParts(selectors).map(({ type, value }, i) => {
    if (type === "literal") return value;
    const prefix = value.startsWith("tag:")
      ? t("rules.taggedPrefix")
      : value.startsWith("group:")
        ? t("rules.groupPrefix")
        : "";
    return (
      <Fragment key={value}>
        {/* Whoever is allowed something comes at the start of the sentence. */}
        {i === 0 && side === "src" ? capital(prefix) : prefix}
        {prefix && " "}
        <strong className="font-semibold">{words(value)}</strong>
      </Fragment>
    );
  });
}

export function Sentence({ rule }: { rule: Rule }) {
  const i18n = useI18n();
  const { t } = i18n;
  const words = useSelectorText("dst");
  const ports = [...new Set(rule.dst.map((d) => d.ports))];
  const uniform = ports.length === 1;
  const services = rule.simple
    ? uniform
      ? portsText(ports[0]!, i18n)
      : rule.dst
          .map((d) => `${words(d.target)}: ${portsText(d.ports, i18n)}`)
          .join(", ")
    : t("rules.special");
  return (
    <span className="flex items-start gap-3">
      <span className="grid size-6 shrink-0 place-items-center">
        <SelectorIcon selector={rule.src[0] ?? "*"} />
      </span>
      <span className="min-w-0">
        <span className="block">
          {t.rich("rules.sentence", {
            many: String(isMany(rule.src)),
            src: () => <Names selectors={rule.src} side="src" />,
            dst: () => (
              <Names
                selectors={[...new Set(rule.dst.map((d) => d.target))]}
                side="dst"
              />
            ),
          })}
        </span>
        <span className="text-muted-foreground block text-sm">
          {capital(services)}
          {rule.proto && t("rules.onlyProto", { proto: protoName(rule.proto) })}
          {rule.via.length > 0 &&
            t("rules.onlyVia", { tags: i18n.listing(rule.via.map(tagName)) })}
        </span>
        <Ending until={rule.until} />
      </span>
    </span>
  );
}
