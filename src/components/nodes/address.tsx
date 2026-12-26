"use client";

import { useState } from "react";
import { toast } from "sonner";

import { useI18n } from "~/i18n";
import { family, problemWithAddress, tidyAddress } from "~/lib/address";
import type { HsNode } from "~/lib/headscale-types";
import { api, type RouterOutputs } from "~/trpc/react";
import { FormDialog, TextField } from "../app/form-dialog";
import { RestartProgress } from "../config/restart-progress";
import { useNetwork } from "../policy/use-policy";

type Ranges = NonNullable<RouterOutputs["nodes"]["addressRanges"]>;

/** Another address for a device, straight in the database of Headscale. */
export function AddressDialog({
  node,
  ranges,
  onClose,
}: {
  node: HsNode;
  ranges: Ranges;
  onClose: () => void;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const utils = api.useUtils();
  const { nodes } = useNetwork();
  const [typed, setTyped] = useState<Record<string, string>>({});
  const change = api.nodes.setAddress.useMutation({
    onSettled: () => utils.invalidate(),
    onSuccess: ({ rules, names }, { changes }) => {
      toast.success(
        t("device.newAddressDone", {
          name: node.name,
          address: i18n.listing(changes.map((c) => c.to)),
        }),
      );
      const left = [
        !rules && t("device.newAddressRules"),
        !names && t("device.newAddressNames"),
      ].filter((text) => text !== false);
      if (left.length) toast.warning(left.join(" "), { duration: Infinity });
    },
  });

  const taken = new Map(
    nodes
      .filter((n) => n.id !== node.id)
      .flatMap((n) => n.addresses.map((a) => [a, n.name] as const)),
  );
  const fields = node.addresses.flatMap((from) => {
    const range = ranges[family(from)];
    if (!range) return [];
    const value = typed[from] ?? from;
    const to = tidyAddress(value);
    return {
      from,
      to,
      value,
      label: `IP${family(from)}`,
      help: t("device.newAddressRange", { range }),
      problem: to ? problemWithAddress(to, range, taken, i18n) : null,
    };
  });
  const changes = fields.filter(({ from, to }) => to && to !== from);

  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={t("device.newAddressOf", { name: node.name })}
      description={t("device.newAddressText")}
      submit={t("device.newAddress")}
      disabled={!changes.length || changes.some((c) => c.problem !== null)}
      progress={<RestartProgress />}
      onSubmit={() =>
        change.mutateAsync({
          id: node.id,
          changes: changes.map(({ from, to }) => ({ from, to })),
        })
      }
    >
      {fields.map(({ from, label, help, value, problem }, i) => (
        <TextField
          key={from}
          id={`address-${label}`}
          label={label}
          help={help}
          problem={problem}
          autoFocus={i === 0}
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
          value={value}
          onValue={(next) => setTyped((all) => ({ ...all, [from]: next }))}
        />
      ))}
      <p className="text-muted-foreground text-sm">
        {t("device.newAddressEffects")}
      </p>
    </FormDialog>
  );
}
