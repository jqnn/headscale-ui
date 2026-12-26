"use client";

import { useState } from "react";

import { useI18n } from "~/i18n";
import { Checkbox } from "~/components/ui/checkbox";
import type { HsNode } from "~/lib/headscale-types";
import { api } from "~/trpc/react";
import { Confirm } from "../app/confirm";
import { useCan } from "../app/viewer";

/** Whether Headscale can keep a device out without forgetting it. */
export const useBlocking = () =>
  api.status.get.useQuery().data?.generation === "0.30";

/** For lost devices: out at once, and back in with one click. */
export function BlockDialog({
  node,
  onClose,
}: {
  node: HsNode;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const can = useCan();
  const utils = api.useUtils();
  const quiet = { meta: { quiet: true } };
  const block = api.nodes.block.useMutation(quiet);
  const revoke = api.keys.revokeJoin.useMutation(quiet);
  const connection = api.nodes.connection.useQuery({ id: node.id }, quiet);
  const keyId = connection.data?.keyId;
  const keys = api.keys.join.useQuery(undefined, {
    enabled: !!keyId,
    ...quiet,
  });
  // A key that still works would let the device in again.
  const key = keys.data?.find(
    (k) => k.id === keyId && k.reusable && k.state === "valid",
  );
  const [withKey, setWithKey] = useState(true);
  return (
    <Confirm
      open
      onOpenChange={onClose}
      title={t("block.ask", { name: node.name })}
      confirm={t("block.block")}
      destructive
      onConfirm={async () => {
        try {
          await block.mutateAsync({ node: { id: node.id, name: node.name } });
          if (key && withKey) await revoke.mutateAsync({ id: key.id });
        } finally {
          await Promise.all([
            utils.nodes.list.invalidate(),
            utils.keys.join.invalidate(),
          ]);
        }
      }}
    >
      <p>{can("devices") ? t("block.text") : t("block.textOwn")}</p>
      {key && (
        <label className="text-foreground mt-4 flex items-start gap-3">
          <Checkbox
            className="mt-1"
            checked={withKey}
            onCheckedChange={(on) => setWithKey(on === true)}
          />
          <span>
            <span className="block font-medium">{t("block.key")}</span>
            <span className="text-muted-foreground block text-sm">
              {t("block.keyText")}
            </span>
          </span>
        </label>
      )}
    </Confirm>
  );
}
