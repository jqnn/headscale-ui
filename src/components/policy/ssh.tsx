"use client";

import { Plus, Terminal } from "lucide-react";
import { useState } from "react";

import { useI18n, type I18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Switch } from "~/components/ui/switch";
import { useFieldError } from "~/hooks/use-field-error";
import { useParam } from "~/hooks/use-param";
import { capital } from "~/lib/format";
import { atLeast } from "~/lib/headscale-types";
import { periodMinutes, validPeriod } from "~/lib/policy/period";
import { setEnding } from "~/lib/policy/endings";
import {
  insertAt,
  removeAt,
  replaceAt,
  setAt,
  strings,
  type SshRule,
} from "~/lib/policy/model";
import { api } from "~/trpc/react";
import { CodeLine } from "../app/copy-button";
import { FormDialog, FormRow } from "../app/form-dialog";
import { ListInput } from "../config/list-input";
import { RemoveRule } from "./remove-rule";
import { RuleList } from "./rule-list";
import { Names } from "./rules";
import { SelectorList } from "./selector-list";
import { SshCheck, useSshCheck } from "./ssh-check";
import { Ending, isAhead, Until } from "./until";
import { usePolicy } from "./use-policy";

function usersText(users: string[], { t, listing }: I18n): string {
  if (!users.includes("autogroup:nonroot")) return listing(users);
  return users.includes("root") ? t("ssh.anyUserRoot") : t("ssh.anyUser");
}

export function Ssh({ editable }: { editable: boolean }) {
  const { t } = useI18n();
  const { policy, text, endings } = usePolicy();
  const generation = api.status.get.useQuery().data?.generation;
  const rules = (Array.isArray(policy.ssh) ? policy.ssh : []).map(
    (rule, i) => ({ rule, until: endings.get(`ssh/${i}`) }),
  );
  const waiting = useSshCheck(policy, generation);
  // Links to a single rule open it.
  const [linked, setLinked] = useParam("rule");
  const [editing, setEditing] = useState<number | "new" | null>(() =>
    editable && linked && rules[Number(linked)] ? Number(linked) : null,
  );
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-[60ch] flex-1 basis-72">{t("ssh.text")}</p>
        {editable && (
          <Button onClick={() => setEditing("new")}>
            <Plus />
            {t("ssh.allow")}
          </Button>
        )}
      </div>
      {rules.length === 0 && (
        <p className="text-muted-foreground mt-5">{t("ssh.none")}</p>
      )}
      {rules.length > 0 && (
        <RuleList
          kind="ssh"
          text={text}
          rules={rules}
          editable={editable}
          onOpen={(_, index) => setEditing(index)}
        >
          {(row) => <SshSentence {...row} />}
        </RuleList>
      )}
      {rules.length > 1 && (
        <p className="text-muted-foreground mt-3 max-w-[60ch] text-sm">
          {t("ssh.order")}
          {generation &&
            atLeast(generation, "0.29") &&
            ` ${t("ssh.orderCheck")}`}
        </p>
      )}
      <div className="mt-8 space-y-2">
        <p className="text-muted-foreground">{t("ssh.enable")}</p>
        <CodeLine
          text="sudo tailscale set --ssh"
          label={t("common.copyCommand")}
        />
      </div>
      {waiting && <SshCheck />}
      {editing !== null && (
        <SshEditor
          {...((editing !== "new" && rules[editing]) || { rule: null })}
          index={editing === "new" ? null : editing}
          count={rules.length}
          onClose={() => {
            setEditing(null);
            setLinked(null);
          }}
        />
      )}
    </>
  );
}

export function SshSentence({
  rule,
  until,
}: {
  rule: SshRule;
  /** When the rule ends on its own. */
  until?: string;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const src = strings(rule.src);
  return (
    <span className="flex items-start gap-3">
      <span className="grid size-6 shrink-0 place-items-center">
        <Terminal className="text-muted-foreground size-5" />
      </span>
      <span className="min-w-0">
        <span className="block">
          {t.rich("ssh.sentence", {
            many: String(
              src.length > 1 || /^(autogroup:|tag:)/.test(src[0] ?? ""),
            ),
            src: () => <Names selectors={src} side="src" />,
            dst: () => <Names selectors={strings(rule.dst)} side="dst" />,
          })}
        </span>
        <span className="text-muted-foreground block text-sm">
          {t("ssh.as", {
            users: usersText(strings(rule.users), i18n),
            check: String(rule.action === "check"),
          })}
          {rule.action === "check" &&
            `, ${periodText(rule.checkPeriod ?? "", i18n)}`}
        </span>
        <Ending until={until} />
      </span>
    </span>
  );
}

function SshEditor({
  rule,
  until: ending,
  index,
  count,
  onClose,
}: {
  rule: SshRule | null;
  until?: string;
  index: number | null;
  count: number;
  onClose: () => void;
}) {
  const { t } = useI18n();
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
  const [period, setPeriod] = useState(rule?.checkPeriod ?? "");
  const [until, setUntil] = useState(ending);
  // A tagged device belongs to nobody who could sign in through the browser.
  const tagged = src.some((s) => /^(tag:|autogroup:tagged$)/.test(s));
  const check = confirm && !tagged;
  const all = [
    ...(nonroot ? ["autogroup:nonroot"] : []),
    ...(root ? ["root"] : []),
    ...named,
  ];

  const next = () => {
    const { checkPeriod: _, ...rest } = rule ?? {};
    const value: SshRule = {
      ...rest,
      action: check ? "check" : "accept",
      src,
      dst,
      users: all,
      ...(check && period ? { checkPeriod: period } : {}),
    };
    const place = ["ssh", index ?? count];
    return setEnding(
      index !== null
        ? replaceAt(text, place, value)
        : count
          ? insertAt(text, place, value)
          : setAt(text, ["ssh"], [value]),
      place,
      until,
    );
  };

  return (
    <FormDialog
      open
      onOpenChange={onClose}
      className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl"
      title={rule ? t("ssh.change") : t("ssh.allow")}
      submit={rule ? t("common.save") : t("common.allow")}
      disabled={
        !src.length ||
        !dst.length ||
        !all.length ||
        !isAhead(until) ||
        (check && !validPeriod(period))
      }
      onSubmit={() =>
        commit(next(), rule ? t("ssh.changed") : t("ssh.allowed"))
      }
    >
      <FormRow label={t("rules.whoAsk")}>
        <SelectorList
          label={t("rules.who")}
          side="ssh-src"
          value={src}
          onChange={setSrc}
        />
      </FormRow>
      <FormRow label={t("ssh.whereAsk")}>
        <SelectorList
          label={t("ssh.where")}
          side="ssh-dst"
          value={dst}
          onChange={setDst}
        />
      </FormRow>
      <div className="space-y-3">
        <p className="font-medium">{t("ssh.asAsk")}</p>
        <Toggle
          id="ssh-nonroot"
          label={t("ssh.anyUserOption")}
          checked={nonroot}
          onChange={setNonroot}
        />
        <Toggle id="ssh-root" label="root" checked={root} onChange={setRoot} />
        {(!nonroot || named.length > 0) && (
          <ListInput
            label={t("ssh.user")}
            placeholder={t("ssh.userPlaceholder")}
            value={named}
            onChange={setNamed}
          />
        )}
      </div>
      <Toggle
        id="ssh-check"
        label={t("ssh.check")}
        help={tagged ? t("ssh.checkTagged") : t("ssh.checkText")}
        disabled={tagged}
        checked={check}
        onChange={setConfirm}
      />
      {check && <Period value={period} onChange={setPeriod} />}
      <Until value={until} onChange={setUntil} />
      {index !== null && (
        <RemoveRule
          label={t("rules.remove")}
          next={(text) => removeAt(text, ["ssh", index])}
          message={t("ssh.removed")}
          onRemoved={onClose}
        />
      )}
    </FormDialog>
  );
}

const CUSTOM = "-";
/** If nothing is set, Headscale uses 12 hours. */
const DEFAULT = "12h";
const PERIODS = ["always", "1h", DEFAULT, "24h", "168h"];

function periodText(period: string, { t }: I18n): string {
  if (period === "always") return t("ssh.periodAlways");
  const minutes = periodMinutes(period || DEFAULT);
  if (minutes === null) return period;
  return minutes % 1440 === 0
    ? t("ssh.periodDays", { n: minutes / 1440 })
    : minutes % 60 === 0
      ? t("ssh.periodHours", { n: minutes / 60 })
      : t("ssh.periodMinutes", { n: minutes });
}

function Period({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const generation = api.status.get.useQuery().data?.generation;
  const [custom, setCustom] = useState(
    value !== "" && !PERIODS.includes(value),
  );
  const { error, on } = useFieldError(
    custom && value !== "" && !validPeriod(value) ? t("ssh.periodHelp") : null,
  );
  const known = PERIODS.filter(
    (p) =>
      p !== "always" ||
      value === p ||
      (generation && atLeast(generation, "0.29")),
  );
  return (
    <FormRow
      label={t("ssh.period")}
      htmlFor="ssh-period"
      help={custom ? t("ssh.periodHelp") : undefined}
      error={error}
    >
      <div className="flex gap-2">
        <Select
          value={custom ? CUSTOM : value || DEFAULT}
          onValueChange={(next) => {
            setCustom(next === CUSTOM);
            onChange(next === CUSTOM ? "" : next);
          }}
        >
          <SelectTrigger id="ssh-period" className="min-w-0 flex-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {known.map((p) => (
              <SelectItem key={p} value={p}>
                {capital(periodText(p, i18n))}
              </SelectItem>
            ))}
            <SelectItem value={CUSTOM}>{t("keys.custom")}</SelectItem>
          </SelectContent>
        </Select>
        {custom && (
          <Input
            autoFocus
            aria-label={t("ssh.period")}
            aria-invalid={error !== null}
            aria-describedby="ssh-period-note"
            {...on}
            placeholder="90m"
            className="w-28"
            value={value}
            onChange={(e) => onChange(e.target.value.trim())}
          />
        )}
      </div>
    </FormRow>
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
