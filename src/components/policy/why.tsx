"use client";

import Link from "next/link";
import { useState } from "react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { listRules } from "~/lib/policy/model";
import { cn } from "~/lib/utils";
import { RuleLink } from "./in-use";
import { usePolicy } from "./use-policy";

/** Answers which rules allow an access, and leads to them. */
export function Why({
  question,
  rules,
  className,
}: {
  question: string;
  /** IDs such as "acls/0". Empty: without any rules everything is allowed. */
  rules: Iterable<string>;
  className?: string;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        aria-label={question}
        className={cn("text-muted-foreground shrink-0", className)}
        onClick={() => setOpen(true)}
      >
        {t("map.why")}
      </Button>
      {open && (
        <Answer
          question={question}
          rules={new Set(rules)}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function Answer({
  question,
  rules,
  onClose,
}: {
  question: string;
  rules: Set<string>;
  onClose: () => void;
}) {
  const { t } = useI18n();
  const { policy, endings, editable } = usePolicy();
  const found = listRules(policy, endings).filter((rule) => rules.has(rule.id));
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="wrap-anywhere">{question}</DialogTitle>
          <DialogDescription>
            {found.length
              ? t("map.whyRules", { n: found.length })
              : t("map.whyOpen")}
          </DialogDescription>
        </DialogHeader>
        {found.length > 0 && (
          <ul className="min-w-0 divide-y">
            {found.map((rule) => (
              <li key={rule.id}>
                <RuleLink rule={rule} />
              </li>
            ))}
          </ul>
        )}
        <DialogFooter showCloseButton>
          {!found.length && editable && (
            <Button asChild>
              <Link href="/access?view=rules">{t("map.whyLimit")}</Link>
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
