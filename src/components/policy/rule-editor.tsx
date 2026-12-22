"use client";

import { ChevronsUpDown, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";

import { useI18n } from "~/i18n";
import { capital } from "~/lib/format";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { SERVICES } from "~/lib/policy/describe";
import {
  removeAt,
  updateRule,
  type Destination,
  type Rule,
} from "~/lib/policy/model";
import { FormDialog } from "../app/form-dialog";
import { Effect } from "./effect";
import { SelectorIcon, SelectorPicker, useSelectorText } from "./selector";
import { SelectorList } from "./selector-list";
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
  const { text, commit } = usePolicy();
  const [src, setSrc] = useState(rule?.src ?? []);
  const [dst, setDst] = useState<Destination[]>(
    rule?.dst.length ? rule.dst : [{ target: "", ports: "*" }],
  );
  const filled = dst.filter((d) => d.target);
  const valid =
    src.length > 0 &&
    filled.length > 0 &&
    filled.every((d) => PORTS.test(d.ports.trim()));
  const next = valid
    ? updateRule(text, rule?.id ?? null, { src, dst: filled })
    : text;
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
      {valid && next !== text && <Effect next={next} />}
      {rule && (
        <Button
          type="button"
          variant="ghost"
          className="text-destructive hover:text-destructive -ml-3.5"
          onClick={async () => {
            await commit(
              removeAt(text, [rule.kind, rule.index]),
              t("rules.removed"),
            ).then(onClose, () => undefined);
          }}
        >
          <Trash2 />
          {t("rules.remove")}
        </Button>
      )}
    </FormDialog>
  );
}

const CUSTOM = "-";

function DestinationRow({
  row,
  chosen,
  onChange,
  onRemove,
}: {
  row: Destination;
  chosen: string[];
  onChange: (patch: Partial<Destination>) => void;
  onRemove?: () => void;
}) {
  const { t } = useI18n();
  const words = useSelectorText("dst");
  const known =
    row.ports === "*" || SERVICES.some((s) => s.ports === row.ports);
  const [custom, setCustom] = useState(!known);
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
      {custom && (
        <Input
          aria-label={t("rules.ports")}
          placeholder="8080, 9000-9010"
          className="w-40"
          value={row.ports}
          aria-invalid={row.ports !== "" && !PORTS.test(row.ports.trim())}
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
    </li>
  );
}
