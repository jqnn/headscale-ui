"use client";

import { ShieldCheck, Tag, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { explainFailure, type Problem } from "~/lib/failure";
import type { HsNode } from "~/lib/headscale-types";
import { inTurn } from "~/lib/in-turn";
import { api } from "~/trpc/react";
import { Confirm } from "../app/confirm";
import { FormDialog } from "../app/form-dialog";
import { Progress } from "../app/progress";
import { useCan } from "../app/viewer";
import { TagPicker } from "../policy/tag-picker";
import { useTags } from "../policy/use-policy";

/** Whether someone may do anything that makes sense for several devices. */
export function useSelecting() {
  const can = useCan();
  return can("devices") || can("routes");
}

/** What can be done with several devices at once. */
export function SelectionBar({
  shown,
  chosen,
  onChange,
  onDone,
}: {
  /** Devices in the list right now. Hidden ones are never touched. */
  shown: HsNode[];
  chosen: ReadonlySet<string>;
  onChange: (next: Set<string>) => void;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const can = useCan();
  const [action, setAction] = useState<"approve" | "tag" | "remove" | null>(
    null,
  );
  const nodes = shown.filter((n) => chosen.has(n.id));
  const waiting = nodes.filter((n) => !n.approved);
  const close = () => setAction(null);
  const done = (message: string) => {
    toast.success(message);
    onDone();
  };
  return (
    <div
      role="region"
      aria-label={t("bulk.label")}
      className="bg-highlight sticky top-16 z-20 mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl px-3 py-2 md:top-3"
    >
      <label className="flex min-w-0 flex-1 basis-40 items-center gap-3.5 font-medium">
        <Checkbox
          className="bg-background ml-1"
          checked={
            nodes.length === 0
              ? false
              : nodes.length === shown.length || "indeterminate"
          }
          onCheckedChange={(on) =>
            onChange(new Set(on === true ? shown.map((n) => n.id) : []))
          }
        />
        <span aria-live="polite">
          {nodes.length
            ? t("bulk.chosen", { n: nodes.length })
            : t("bulk.all", { n: shown.length })}
        </span>
      </label>
      <div className="flex flex-wrap gap-2">
        {can("devices") && waiting.length > 0 && (
          <Button variant="outline" onClick={() => setAction("approve")}>
            <ShieldCheck />
            {t("attention.approve")}
          </Button>
        )}
        {can("routes") && (
          <Button
            variant="outline"
            disabled={!nodes.length}
            onClick={() => setAction("tag")}
          >
            <Tag />
            {t("device.giveTag")}
          </Button>
        )}
        {can("devices") && (
          <Button
            variant="outline"
            disabled={!nodes.length}
            onClick={() => setAction("remove")}
          >
            <Trash2 />
            {t("common.remove")}
          </Button>
        )}
        <Button variant="ghost" onClick={onDone}>
          {t("common.done")}
        </Button>
      </div>
      {action === "approve" && (
        <ApproveAll nodes={waiting} onClose={close} onDone={done} />
      )}
      {action === "tag" && (
        <TagAll nodes={nodes} onClose={close} onDone={done} />
      )}
      {action === "remove" && (
        <RemoveAll nodes={nodes} onClose={close} onDone={done} />
      )}
    </div>
  );
}

type Step = {
  nodes: HsNode[];
  onClose: () => void;
  onDone: (message: string) => void;
};

/** One device after the other. In the end there is one answer for all. */
function useEach(nodes: HsNode[]) {
  const i18n = useI18n();
  const { t, listing } = i18n;
  const utils = api.useUtils();
  const [step, setStep] = useState({ at: 0, n: 0, name: "" });
  return {
    names: t("bulk.names", {
      names: nodes
        .slice(0, 8)
        .map((n) => n.name)
        .join(", "),
      more: Math.max(0, nodes.length - 8),
    }),
    progress: step.n > 1 && (
      <Progress at={step.at - 1} of={step.n}>
        {t("bulk.step", step)}
      </Progress>
    ),
    each: async (work: (node: HsNode) => Promise<unknown>) => {
      try {
        const failed = await inTurn(nodes, (node, index) => {
          setStep({ at: index + 1, n: nodes.length, name: node.name });
          return work(node);
        });
        if (!failed[0]) return;
        if (failed.length === nodes.length) throw failed[0].error;
        throw new Error(
          t("bulk.partly", {
            done: nodes.length - failed.length,
            n: nodes.length,
            names: listing(failed.map((f) => f.item.name)),
            reason: explainFailure(failed[0].error as Problem, i18n).text,
          }),
        );
      } finally {
        await utils.nodes.list.invalidate();
      }
    },
  };
}

/** The dialog says what went wrong, once for all of them. */
const QUIET = { meta: { quiet: true } };
const target = ({ id, name }: HsNode) => ({ id, name });

function ApproveAll({ nodes, onClose, onDone }: Step) {
  const { t } = useI18n();
  const approve = api.nodes.approve.useMutation(QUIET);
  const { each, names, progress } = useEach(nodes);
  const n = nodes.length;
  return (
    <Confirm
      open
      onOpenChange={onClose}
      title={t("bulk.approveAsk", { n })}
      confirm={t("attention.approve")}
      progress={progress}
      onConfirm={async () => {
        await each((node) => approve.mutateAsync({ node: target(node) }));
        onDone(t("bulk.approved", { n }));
      }}
    >
      {names}
    </Confirm>
  );
}

function RemoveAll({ nodes, onClose, onDone }: Step) {
  const { t } = useI18n();
  const remove = api.nodes.delete.useMutation(QUIET);
  const { each, names, progress } = useEach(nodes);
  const n = nodes.length;
  return (
    <Confirm
      open
      onOpenChange={onClose}
      title={t("bulk.removeAsk", { n })}
      confirm={t("common.remove")}
      destructive
      progress={progress}
      onConfirm={async () => {
        await each((node) => remove.mutateAsync({ node: target(node) }));
        onDone(t("bulk.removed", { n }));
      }}
    >
      <p className="mb-2">{t("bulk.removeText")}</p>
      <p className="wrap-anywhere">{names}</p>
    </Confirm>
  );
}

function TagAll({ nodes, onClose, onDone }: Step) {
  const { t } = useI18n();
  const { ensure } = useTags();
  const setTags = api.nodes.setTags.useMutation(QUIET);
  const { each, progress } = useEach(nodes);
  const [tags, setLocal] = useState<string[]>([]);
  const n = nodes.length;
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={t("bulk.tagTitle", { n })}
      description={
        nodes.some((node) => !node.tags.length)
          ? t("bulk.tagWarning")
          : t("bulk.tagText")
      }
      submit={t("device.giveTag")}
      disabled={!tags.length}
      onSubmit={async () => {
        await ensure(tags);
        await each((node) =>
          setTags.mutateAsync({
            node: target(node),
            tags: [...new Set([...node.tags, ...tags])],
          }),
        );
        onDone(t("bulk.tagged", { n }));
      }}
    >
      <TagPicker value={tags} onChange={setLocal} />
      {setTags.isPending && progress}
    </FormDialog>
  );
}
