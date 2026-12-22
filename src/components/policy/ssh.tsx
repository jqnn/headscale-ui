"use client";

import { Plus, Terminal, Trash2 } from "lucide-react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import { Switch } from "~/components/ui/switch";
import { listing } from "~/lib/format";
import {
  insertAt,
  removeAt,
  setAt,
  strings,
  type SshRule,
} from "~/lib/policy/model";
import { CodeLine } from "../app/copy-button";
import { FormDialog, FormRow } from "../app/form-dialog";
import { ListInput } from "../config/list-input";
import { Names } from "./rules";
import { SelectorList } from "./selector-list";
import { usePolicy } from "./use-policy";

function usersText(users: string[]): string {
  if (!users.includes("autogroup:nonroot")) return listing(users);
  return users.includes("root")
    ? "jeder Benutzer, auch root"
    : "jeder Benutzer außer root";
}

export function Ssh({ editable }: { editable: boolean }) {
  const { policy } = usePolicy();
  const rules = Array.isArray(policy.ssh) ? policy.ssh : [];
  const [editing, setEditing] = useState<number | "new" | null>(null);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-[60ch] flex-1 basis-72">
          Mit Tailscale SSH meldest du dich ohne Passwort und ohne
          Schlüsseldateien an. Wer wohin darf, steht hier.
        </p>
        {editable && (
          <Button onClick={() => setEditing("new")}>
            <Plus />
            SSH erlauben
          </Button>
        )}
      </div>
      {rules.length > 0 && (
        <ul className="mt-5 divide-y border-y">
          {rules.map((rule, index) => (
            <li key={index}>
              <button
                type="button"
                disabled={!editable}
                onClick={() => setEditing(index)}
                className="enabled:hover:bg-muted -mx-3 flex w-[calc(100%+1.5rem)] items-start gap-3 rounded-lg px-3 py-3.5 text-left"
              >
                <Terminal className="text-muted-foreground mt-0.5 size-5 shrink-0" />
                <span className="min-w-0">
                  <span className="block">
                    <Names selectors={strings(rule.src)} side="src" />{" "}
                    {strings(rule.src).length > 1 ||
                    /^(autogroup:|tag:)/.test(strings(rule.src)[0] ?? "")
                      ? "dürfen"
                      : "darf"}{" "}
                    sich auf <Names selectors={strings(rule.dst)} side="dst" />{" "}
                    anmelden
                  </span>
                  <span className="text-muted-foreground block text-sm">
                    Als {usersText(strings(rule.users))}
                    {rule.action === "check" &&
                      ", mit erneuter Anmeldung im Browser"}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-8 space-y-2">
        <p className="text-muted-foreground">
          SSH muss auf dem Zielgerät eingeschaltet sein. Das geht mit diesem
          Befehl:
        </p>
        <CodeLine text="sudo tailscale set --ssh" label="Befehl kopieren" />
      </div>
      {editing !== null && (
        <SshEditor
          rule={editing === "new" ? null : (rules[editing] ?? null)}
          index={editing === "new" ? null : editing}
          count={rules.length}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function SshEditor({
  rule,
  index,
  count,
  onClose,
}: {
  rule: SshRule | null;
  index: number | null;
  count: number;
  onClose: () => void;
}) {
  const { text, commit } = usePolicy();
  const [src, setSrc] = useState(strings(rule?.src));
  const [dst, setDst] = useState(strings(rule?.dst));
  const users = strings(rule?.users);
  const [nonroot, setNonroot] = useState(
    rule ? users.includes("autogroup:nonroot") : true,
  );
  const [root, setRoot] = useState(users.includes("root"));
  const [named, setNamed] = useState(
    users.filter((u) => u !== "root" && u !== "autogroup:nonroot"),
  );
  const [confirm, setConfirm] = useState(rule?.action === "check");
  // Ein Gerät mit Tag gehört niemandem, der sich im Browser anmelden könnte.
  const tagged = src.some((s) => /^(tag:|autogroup:tagged$)/.test(s));
  const check = confirm && !tagged;
  const all = [
    ...(nonroot ? ["autogroup:nonroot"] : []),
    ...(root ? ["root"] : []),
    ...named,
  ];

  const next = () => {
    const { checkPeriod, ...rest } = rule ?? {};
    const value: SshRule = {
      ...rest,
      action: check ? "check" : "accept",
      src,
      dst,
      users: all,
      ...(check && checkPeriod ? { checkPeriod } : {}),
    };
    if (index !== null) return setAt(text, ["ssh", index], value);
    return count
      ? insertAt(text, ["ssh", count], value)
      : setAt(text, ["ssh"], [value]);
  };

  return (
    <FormDialog
      open
      onOpenChange={onClose}
      className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl"
      title={rule ? "SSH-Regel ändern" : "SSH erlauben"}
      submit={rule ? "Speichern" : "Erlauben"}
      disabled={!src.length || !dst.length || !all.length}
      onSubmit={() =>
        commit(next(), rule ? "SSH-Regel geändert." : "SSH erlaubt.")
      }
    >
      <FormRow label="Wer?">
        <SelectorList
          label="Wer"
          side="ssh-src"
          value={src}
          onChange={setSrc}
        />
      </FormRow>
      <FormRow label="Darf sich wo anmelden?">
        <SelectorList label="Wo" side="ssh-dst" value={dst} onChange={setDst} />
      </FormRow>
      <div className="space-y-3">
        <p className="font-medium">Als welcher Benutzer?</p>
        <Toggle
          id="ssh-nonroot"
          label="Jeder Benutzer außer root"
          checked={nonroot}
          onChange={setNonroot}
        />
        <Toggle id="ssh-root" label="root" checked={root} onChange={setRoot} />
        {(!nonroot || named.length > 0) && (
          <ListInput
            label="Benutzer"
            placeholder="Bestimmter Benutzer, zum Beispiel deploy"
            value={named}
            onChange={setNamed}
          />
        )}
      </div>
      <Toggle
        id="ssh-check"
        label="Vorher im Browser bestätigen"
        help={
          tagged
            ? "Geht nicht, wenn sich Geräte mit Tag anmelden dürfen. Lege für sie eine eigene Regel an."
            : "Verlangt regelmäßig eine neue Anmeldung über deinen Identity Provider. Ohne einen solchen bestätigst du auf dem Server mit headscale auth approve."
        }
        disabled={tagged}
        checked={check}
        onChange={setConfirm}
      />
      {index !== null && (
        <Button
          type="button"
          variant="ghost"
          className="text-destructive hover:text-destructive -ml-3.5"
          onClick={() =>
            commit(removeAt(text, ["ssh", index]), "SSH-Regel entfernt.").then(
              onClose,
              () => undefined,
            )
          }
        >
          <Trash2 />
          Regel entfernen
        </Button>
      )}
    </FormDialog>
  );
}

function Toggle({
  id,
  label,
  help,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  help?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-6">
      <label htmlFor={id}>
        {label}
        {help && (
          <span className="text-muted-foreground block text-sm">{help}</span>
        )}
      </label>
      <Switch
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
      />
    </div>
  );
}
