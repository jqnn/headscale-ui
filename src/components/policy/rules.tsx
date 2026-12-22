"use client";

import { Plus } from "lucide-react";
import { Fragment, useState } from "react";

import { Button } from "~/components/ui/button";
import { portsText } from "~/lib/policy/describe";
import { listRules, setAt, type Rule } from "~/lib/policy/model";
import { FormDialog } from "../app/form-dialog";
import { Effect } from "./effect";
import { RuleEditor } from "./rule-editor";
import { SelectorIcon, useSelectorText } from "./selector";
import { usePolicy } from "./use-policy";

const TEMPLATES = [
  {
    id: "home",
    title: "Eigene Geräte und gemeinsame Server",
    text: "Jede Person erreicht ihre eigenen Geräte und alle Geräte mit Tag. Fremde Laptops und Telefone bleiben gesperrt. Exit-Nodes stehen allen offen.",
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
    title: "Nur eigene Geräte",
    text: "Jede Person erreicht nur, was ihr selbst gehört. Alles andere gibst du danach einzeln frei.",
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
  const { policy, text, commit } = usePolicy();
  const [editing, setEditing] = useState<Rule | "new" | null>(null);
  const [template, setTemplate] = useState<(typeof TEMPLATES)[number] | null>(
    null,
  );
  const rules = listRules(policy);
  const open = policy.acls === undefined && policy.grants === undefined;
  const templated = template ? setAt(text, ["acls"], template.rules) : text;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-[60ch] flex-1 basis-72">
          {open
            ? "Zurzeit dürfen sich alle Geräte gegenseitig erreichen. Sobald es eine Regel gibt, ist alles andere gesperrt."
            : rules.length
              ? "Erlaubt ist nur, was hier steht. Alles andere ist gesperrt."
              : "Zurzeit ist jeder Zugriff gesperrt, weil es keine Regel gibt."}
        </p>
        {editable && (
          <Button onClick={() => setEditing("new")}>
            <Plus />
            Zugriff erlauben
          </Button>
        )}
      </div>

      {rules.length > 0 && (
        <ul className="mt-5 divide-y border-y">
          {rules.map((rule) => (
            <li key={rule.id}>
              <button
                type="button"
                disabled={!editable}
                onClick={() => (rule.simple ? setEditing(rule) : onText())}
                className="enabled:hover:bg-muted -mx-3 block w-[calc(100%+1.5rem)] rounded-lg px-3 py-3.5 text-left"
              >
                <Sentence rule={rule} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {editable && rules.length === 0 && (
        <section className="mt-8">
          <h2 className="text-[1.0625rem] font-semibold">
            Oder fang mit einer Vorlage an
          </h2>
          <ul className="mt-3 grid gap-3 sm:grid-cols-2">
            {TEMPLATES.map((t) => (
              <li key={t.id} className="flex flex-col rounded-xl border p-5">
                <h3 className="font-semibold">{t.title}</h3>
                <p className="text-muted-foreground mt-1 mb-4 flex-1">
                  {t.text}
                </p>
                <Button
                  variant="outline"
                  className="self-start"
                  onClick={() => setTemplate(t)}
                >
                  Verwenden
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {editing && (
        <RuleEditor
          rule={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {template && (
        <FormDialog
          open
          onOpenChange={() => setTemplate(null)}
          title={template.title}
          description={template.text}
          submit="Verwenden"
          className="sm:max-w-xl"
          onSubmit={() => commit(templated, "Die Regeln gelten ab sofort.")}
        >
          <Effect next={templated} />
        </FormDialog>
      )}
    </>
  );
}

const isMany = (selectors: string[]) =>
  selectors.length > 1 || /^(\*|autogroup:|tag:)/.test(selectors[0] ?? "");

export function Names({
  selectors,
  side,
}: {
  selectors: string[];
  side: "src" | "dst";
}) {
  const words = useSelectorText(side);
  return selectors.map((selector, i) => (
    <Fragment key={selector}>
      {i > 0 && (i === selectors.length - 1 ? " und " : ", ")}
      {selector.startsWith("tag:")
        ? "Geräte mit Tag "
        : selector.startsWith("group:") && "Gruppe "}
      <strong className="font-semibold">{words(selector)}</strong>
    </Fragment>
  ));
}

function Sentence({ rule }: { rule: Rule }) {
  const words = useSelectorText("dst");
  const ports = [...new Set(rule.dst.map((d) => d.ports))];
  const uniform = ports.length === 1;
  const services = rule.simple
    ? uniform
      ? portsText(ports[0]!)
      : rule.dst
          .map((d) => `${words(d.target)}: ${portsText(d.ports)}`)
          .join(", ")
    : "Mit besonderen Angaben, die du im Text bearbeitest";
  const line = services.charAt(0).toUpperCase() + services.slice(1);
  return (
    <span className="flex items-start gap-3">
      <span className="grid size-6 shrink-0 place-items-center">
        <SelectorIcon selector={rule.src[0] ?? "*"} />
      </span>
      <span className="min-w-0">
        <span className="block">
          <Names selectors={rule.src} side="src" />{" "}
          {isMany(rule.src) ? "dürfen" : "darf"} auf{" "}
          <Names
            selectors={[...new Set(rule.dst.map((d) => d.target))]}
            side="dst"
          />{" "}
          zugreifen
        </span>
        <span className="text-muted-foreground block text-sm">
          {line}
          {rule.proto && `, nur ${rule.proto.toUpperCase()}`}
        </span>
      </span>
    </span>
  );
}
