"use client";

import { ChevronDown, ChevronsUpDown, Plus, X } from "lucide-react";
import { useState } from "react";

import { useI18n } from "~/i18n";
import { capital } from "~/lib/format";
import { Button } from "~/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "~/components/ui/collapsible";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { useFieldError } from "~/hooks/use-field-error";
import { atLeast } from "~/lib/headscale-types";
import { protoName, SERVICES } from "~/lib/policy/describe";
import {
  defineTags,
  hasPorts,
  removeAt,
  updateRule,
  type Destination,
  type Rule,
} from "~/lib/policy/model";
import { allowsVia } from "~/lib/policy/upgrade";
import { api } from "~/trpc/react";
import { FieldError } from "../app/failure";
import { FormDialog, FormRow } from "../app/form-dialog";
import { Effect } from "./effect";
import { RemoveRule } from "./remove-rule";
import { SelectorIcon, SelectorPicker, useSelectorText } from "./selector";
import { SelectorList } from "./selector-list";
import { TagPicker } from "./tag-picker";
import { isAhead, Until } from "./until";
import { usePolicy } from "./use-policy";

const PORTS = /^(\*|\d{1,5}(-\d{1,5})?(\s*,\s*\d{1,5}(-\d{1,5})?)*)$/;

export function RuleEditor({
  rule,
  onClose,
}: {
  rule: Rule | null;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { policy, text, commit } = usePolicy();
  const generation = api.status.get.useQuery().data?.generation;
  const [src, setSrc] = useState(rule?.src ?? []);
  const [dst, setDst] = useState<Destination[]>(
    rule?.dst.length ? rule.dst : [{ target: "", ports: "*" }],
  );
  const [proto, setProto] = useState(rule?.proto ?? ANY);
  const [via, setVia] = useState(rule?.via ?? []);
  const [until, setUntil] = useState(rule?.until);
  const filled = dst.filter((d) => d.target);
  const noPorts = proto !== ANY && !hasPorts(proto);
  const badVia = via.length
    ? filled.find((d) => !allowsVia(policy, d.target))
    : undefined;
  const valid =
    src.length > 0 &&
    filled.length > 0 &&
    !badVia &&
    isAhead(until) &&
    filled.every((d) => noPorts || PORTS.test(d.ports.trim()));
  const next = valid
    ? defineTags(
        updateRule(text, rule?.id ?? null, {
          src,
          dst: noPorts ? filled.map((d) => ({ ...d, ports: "*" })) : filled,
          proto: proto === ANY ? undefined : proto,
          via,
          until,
        }),
        via,
      )
    : text;
  const words = useSelectorText("dst");
  const setRow = (index: number, patch: Partial<Destination>) =>
    setDst(dst.map((d, i) => (i === index ? { ...d, ...patch } : d)));

  return (
    <FormDialog
      open
      onOpenChange={onClose}
      className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl"
      title={rule ? t("rules.change") : t("rules.allow")}
      submit={rule ? t("common.save") : t("common.allow")}
      disabled={!valid || next === text}
      onSubmit={() =>
        commit(next, rule ? t("rules.changed") : t("rules.allowed"))
      }
    >
      <div className="space-y-2">
        <p className="font-medium">{t("rules.whoAsk")}</p>
        <SelectorList
          label={t("rules.who")}
          side="src"
          value={src}
          onChange={setSrc}
          add={src.length ? t("rules.more") : t("common.select")}
        />
      </div>
      <div className="space-y-2">
        <p className="font-medium">{t("rules.whatAsk")}</p>
        <ul className="space-y-2">
          {dst.map((row, index) => (
            <DestinationRow
              key={index}
              row={row}
              chosen={dst.map((d) => d.target)}
              ports={!noPorts}
              onChange={(patch) => setRow(index, patch)}
              onRemove={
                dst.length > 1
                  ? () => setDst(dst.filter((_, i) => i !== index))
                  : undefined
              }
            />
          ))}
        </ul>
        <Button
          type="button"
          variant="ghost"
          onClick={() => setDst([...dst, { target: "", ports: "*" }])}
        >
          <Plus />
          {t("rules.addTarget")}
        </Button>
      </div>
      <Until value={until} onChange={setUntil} />
      <Collapsible defaultOpen={proto !== ANY || via.length > 0}>
        <CollapsibleTrigger className="group flex items-center gap-1.5 rounded-md font-medium">
          {t("addDevice.more")}
          <ChevronDown className="text-muted-foreground size-4 transition-transform group-data-open:rotate-180" />
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-4 pt-3">
          <FormRow
            label={t("rules.proto")}
            htmlFor="rule-proto"
            help={
              noPorts
                ? t("rules.protoNoPorts", { proto: protoName(proto) })
                : undefined
            }
          >
            <Select value={proto} onValueChange={setProto}>
              <SelectTrigger id="rule-proto" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ANY}>{t("rules.protoAny")}</SelectItem>
                {[
                  ...new Set([...PROTOS, ...(rule?.proto ? [rule.proto] : [])]),
                ].map((p) => (
                  <SelectItem key={p} value={p}>
                    {protoName(p)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormRow>
          {generation && atLeast(generation, "0.29") && (
            <FormRow
              label={t("rules.via")}
              help={t("rules.viaHelp")}
              error={
                badVia && t("rules.viaBad", { target: words(badVia.target) })
              }
            >
              <TagPicker value={via} onChange={setVia} />
            </FormRow>
          )}
        </CollapsibleContent>
      </Collapsible>
      {valid && next !== text && <Effect next={next} />}
      {rule && (
        <RemoveRule
          label={t("rules.remove")}
          next={(text) => removeAt(text, [rule.kind, rule.index])}
          message={t("rules.removed")}
          onRemoved={onClose}
        />
      )}
    </FormDialog>
  );
}

const CUSTOM = "-";
const ANY = "-";
const PROTOS = ["tcp", "udp", "icmp", "sctp"];

function DestinationRow({
  row,
  chosen,
  ports,
  onChange,
  onRemove,
}: {
  row: Destination;
  chosen: string[];
  /** false: the protocol has none. */
  ports: boolean;
  onChange: (patch: Partial<Destination>) => void;
  onRemove?: () => void;
}) {
  const { t } = useI18n();
  const words = useSelectorText("dst");
  const known =
    row.ports === "*" || SERVICES.some((s) => s.ports === row.ports);
  const [custom, setCustom] = useState(!known);
  const { error, on } = useFieldError(
    ports && custom && row.ports.trim() && !PORTS.test(row.ports.trim())
      ? t("rules.portsBad")
      : null,
  );
  return (
    <li className="flex flex-wrap items-center gap-2">
      <SelectorPicker
        side="dst"
        chosen={chosen}
        onPick={(target) => onChange({ target })}
      >
        <Button
          type="button"
          variant="outline"
          className="min-w-0 flex-1 basis-48 justify-start font-normal"
        >
          {row.target ? (
            <>
              <SelectorIcon selector={row.target} />
              <span className="truncate">{words(row.target)}</span>
            </>
          ) : (
            <span className="text-muted-foreground">
              {t("rules.chooseTarget")}
            </span>
          )}
          <ChevronsUpDown className="text-muted-foreground ml-auto" />
        </Button>
      </SelectorPicker>
      {ports && (
        <Select
          value={custom ? CUSTOM : row.ports}
          onValueChange={(value) => {
            setCustom(value === CUSTOM);
            onChange({ ports: value === CUSTOM ? "" : value });
          }}
        >
          <SelectTrigger aria-label={t("rules.services")} className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="*">{t("rules.allServices")}</SelectItem>
            {SERVICES.map((s) => (
              <SelectItem key={s.ports} value={s.ports}>
                {capital(t(`policy.services.${s.id}`))}
              </SelectItem>
            ))}
            <SelectItem value={CUSTOM}>{t("rules.ownPorts")}</SelectItem>
          </SelectContent>
        </Select>
      )}
      {ports && custom && (
        <Input
          aria-label={t("rules.ports")}
          placeholder="8080, 9000-9010"
          className="w-40"
          value={row.ports}
          aria-invalid={error !== null}
          {...on}
          onChange={(e) => onChange({ ports: e.target.value })}
        />
      )}
      {onRemove && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t("rules.removeTarget")}
          onClick={onRemove}
        >
          <X />
        </Button>
      )}
      {error && <FieldError className="basis-full">{error}</FieldError>}
    </li>
  );
}
