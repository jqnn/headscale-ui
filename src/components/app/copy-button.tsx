"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";

/** Without HTTPS the browser blocks the clipboard, so there is a fallback. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = document.createElement("textarea");
    field.value = text;
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.append(field);
    field.select();
    const ok = document.execCommand("copy");
    field.remove();
    return ok;
  }
}

export function useCopy() {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1800);
    return () => clearTimeout(timer);
  }, [copied]);
  return {
    copied,
    copy: async (text: string) => {
      if (await copyText(text)) setCopied(true);
      else toast.error(t("app.copyFailed"));
    },
  };
}

export function CopyButton({
  text,
  label,
  withText,
  ...props
}: { text: string; label: string; withText?: boolean } & Omit<
  React.ComponentProps<typeof Button>,
  "children"
>) {
  const { t } = useI18n();
  const { copied, copy } = useCopy();
  return (
    <Button
      type="button"
      variant="outline"
      size={withText ? "default" : "icon"}
      aria-label={label}
      title={label}
      onClick={() => copy(text)}
      {...props}
    >
      {copied ? <Check className="text-success" /> : <Copy />}
      {withText && (copied ? t("app.copied") : label)}
    </Button>
  );
}

/** Command or key to copy down, with a copy button. */
export function CodeLine({ text, label }: { text: string; label: string }) {
  return (
    <div className="bg-muted flex items-start gap-2 rounded-xl p-2 pl-4">
      <code className="min-w-0 flex-1 py-1.5 font-mono text-[0.8125rem] leading-relaxed wrap-anywhere">
        {text}
      </code>
      <CopyButton text={text} label={label} />
    </div>
  );
}
