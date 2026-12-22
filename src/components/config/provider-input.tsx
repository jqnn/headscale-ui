"use client";

import Link from "next/link";
import { useId, useState } from "react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import {
  DNS_PROVIDERS,
  type DnsProviderField,
} from "~/lib/config/dns-providers";
import { HIDDEN } from "~/lib/config/document";
import { plain } from "~/lib/format";

type Value = Record<string, unknown>;
const NONE = "none";

/** DNS-Anbieter für Zertifikate, mit den Angaben, die er braucht. */
export function ProviderInput({
  id,
  value,
  saved,
  disabled,
  onChange,
}: {
  id: string;
  value: Value;
  /** Stand in der Datei, Geheimnisse verdeckt. */
  saved: Value;
  disabled: boolean;
  onChange: (next: Value | null) => void;
}) {
  const { t } = useI18n();
  const name = plain(value.name);
  const provider = DNS_PROVIDERS.find((p) => p.name === name);
  return (
    <div className="space-y-4">
      <Select
        value={name || NONE}
        disabled={disabled}
        onValueChange={(next) =>
          onChange(
            next === NONE
              ? null
              : next === saved.name
                ? saved
                : {
                    name: next,
                    ...Object.fromEntries(
                      DNS_PROVIDERS.find((p) => p.name === next)!
                        .fields.filter((f) => f.options)
                        .map((f) => [f.key, f.options![0]]),
                    ),
                  },
          )
        }
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>{t("config.noProvider")}</SelectItem>
          {DNS_PROVIDERS.map((p) => (
            <SelectItem key={p.name} value={p.name}>
              {p.name === "rfc2136" ? t("dnsProvider.rfc2136") : p.label}
            </SelectItem>
          ))}
          {name && !provider && <SelectItem value={name}>{name}</SelectItem>}
        </SelectContent>
      </Select>
      {provider?.fields.map((field) => (
        <ProviderField
          key={`${name}.${field.key}`}
          field={field}
          value={plain(value[field.key])}
          saved={name === saved.name ? plain(saved[field.key]) : ""}
          disabled={disabled}
          onChange={(next) => {
            const { [field.key]: _, ...rest } = value;
            onChange(next ? { ...rest, [field.key]: next } : rest);
          }}
        />
      ))}
      {name && !provider && (
        <p className="text-muted-foreground text-sm">
          {t.rich("config.otherProvider", {
            name,
            link: (c) => (
              <Link
                href="/einstellungen/datei"
                className="text-foreground underline underline-offset-4"
              >
                {c}
              </Link>
            ),
          })}
        </p>
      )}
    </div>
  );
}

function ProviderField({
  field,
  value,
  saved,
  disabled,
  onChange,
}: {
  field: DnsProviderField;
  value: string;
  saved: string;
  disabled: boolean;
  onChange: (next: string) => void;
}) {
  const { t, text } = useI18n();
  const id = useId();
  const [replacing, setReplacing] = useState(false);
  const stored = field.secret && value === saved && saved !== "" && !replacing;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">
        {text(field.label)}
        {field.optional && (
          <span className="text-muted-foreground font-normal">
            {" "}
            {t("common.optional")}
          </span>
        )}
      </label>
      {stored ? (
        <div className="flex items-center gap-3">
          <span className="text-muted-foreground min-w-0 flex-1 break-all">
            {saved === HIDDEN
              ? t("common.stored")
              : t("common.fromFile", { path: saved.replace(/^file:/, "") })}
          </span>
          {!disabled && (
            <Button variant="outline" onClick={() => setReplacing(true)}>
              {t("common.replace")}
            </Button>
          )}
        </div>
      ) : field.options ? (
        <Select value={value} disabled={disabled} onValueChange={onChange}>
          <SelectTrigger id={id} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[...new Set([...field.options, value])]
              .filter(Boolean)
              .map((o) => (
                <SelectItem key={o} value={o}>
                  {o}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      ) : (
        <Input
          id={id}
          type={field.secret ? "password" : "text"}
          autoComplete={field.secret ? "new-password" : "off"}
          autoFocus={replacing}
          autoCapitalize="none"
          spellCheck={false}
          disabled={disabled}
          placeholder={field.placeholder}
          value={field.secret && value === saved ? "" : value}
          onChange={(e) =>
            onChange(e.target.value.trim() || (field.secret ? saved : ""))
          }
          onBlur={() => value === saved && setReplacing(false)}
        />
      )}
      {field.help && (
        <p className="text-muted-foreground text-sm">{text(field.help)}</p>
      )}
    </div>
  );
}
