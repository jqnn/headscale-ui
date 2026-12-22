"use client";

import { Check, Loader2 } from "lucide-react";
import { useState } from "react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { Switch } from "~/components/ui/switch";
import { IDENTITY_PROVIDERS, OTHER } from "~/lib/providers";
import { api } from "~/trpc/react";
import { ChoiceCards } from "../app/choice";
import { CodeLine } from "../app/copy-button";
import { Notice, Page, PageHeader, Section } from "../app/page";
import { useDraft } from "../config/draft";
import { ConfigGate } from "../config/gate";
import { OptionField, OptionGroups, option } from "../config/option-field";
import { BACK } from "./section-page";

const CHOICES = [...IDENTITY_PROVIDERS, OTHER];

export function OidcPage() {
  const { t } = useI18n();
  return (
    <Page>
      <PageHeader
        back={BACK}
        title={t("nav.oidc")}
        description={t("oidc.text")}
      />
      <ConfigGate>
        <Oidc />
      </ConfigGate>
    </Page>
  );
}

function Oidc() {
  const { t, text } = useI18n();
  const draft = useDraft();
  const issuer = draft.get<string>("oidc.issuer") ?? "";
  const stored = draft.isSet("oidc.issuer");
  const removing = draft.isChanged("oidc");
  const [opened, setOpened] = useState(false);
  const on = !removing && (stored || opened || issuer !== "");
  const [picked, setPicked] = useState<string>();
  const provider =
    CHOICES.find((p) => p.id === picked) ??
    (issuer
      ? (IDENTITY_PROVIDERS.find((p) => p.matches.test(issuer)) ?? OTHER)
      : undefined);

  const toggle = (next: boolean) => {
    draft.reset("oidc");
    setPicked(undefined);
    setOpened(next);
    if (!next && stored) draft.set("oidc", null);
  };
  const pick = (id: string) => {
    setPicked(id);
    const next = CHOICES.find((p) => p.id === id)!;
    if (next.fixed) draft.set("oidc.issuer", next.issuer);
    else if (IDENTITY_PROVIDERS.some((p) => p.fixed && p.issuer === issuer))
      draft.set("oidc.issuer", "");
    // Only prefill during the first setup, never over existing values.
    if (!stored)
      draft.setMany({
        "oidc.pkce.enabled": next.pkce ? true : null,
        "oidc.require_verified_email": next.unverifiedEmail ? false : null,
      });
  };

  const lists = [
    "oidc.allowed_domains",
    "oidc.allowed_emails",
    "oidc.allowed_groups",
  ];
  const unrestricted = lists.every((key) => !draft.get<string[]>(key)?.length);
  const server = draft.get<string>("server_url").replace(/\/+$/, "");

  return (
    <>
      <Section
        title={<label htmlFor="oidc-on">{t("oidc.enable")}</label>}
        description={removing ? t("oidc.removing") : t("oidc.toggleText")}
        action={
          <Switch
            id="oidc-on"
            checked={on}
            disabled={!draft.mayEdit("oidc")}
            onCheckedChange={toggle}
          />
        }
      />
      {on && (
        <>
          <Section title={t("oidc.which")}>
            <ChoiceCards
              label={t("oidc.provider")}
              value={provider?.id}
              disabled={!draft.mayEdit("oidc")}
              onChange={pick}
              choices={CHOICES.map((p) => ({
                value: p.id,
                title: p.id === OTHER.id ? t("identity.other.title") : p.title,
              }))}
            />
            {provider && (
              <div className="mt-5 space-y-3">
                <ol className="list-decimal space-y-1 pl-5">
                  {provider.steps.map((step) => (
                    <li key={step} className="pl-1">
                      {text(step)}
                    </li>
                  ))}
                </ol>
                <p className="font-medium">{t("oidc.redirect")}</p>
                <CodeLine
                  text={`${server}/oidc/callback`}
                  label={t("common.copyAddress")}
                />
              </div>
            )}
          </Section>
          {provider && (
            <>
              <Section title={t("oidc.connection")}>
                <div className="-my-2 divide-y">
                  {!provider.fixed && (
                    <OptionField
                      option={{
                        ...option("oidc.issuer"),
                        placeholder: provider.issuer,
                      }}
                    />
                  )}
                  <OptionField option={option("oidc.client_id")} />
                  {!draft.isSet("oidc.client_secret_path") && (
                    <OptionField option={option("oidc.client_secret")} />
                  )}
                </div>
                {draft.mayEdit("oidc") && (
                  <TestProvider key={issuer} issuer={issuer} />
                )}
              </Section>
              {provider.id === "google" && unrestricted && (
                <Notice tone="warning">
                  <p className="font-semibold">{t("oidc.googleOpen")}</p>
                  <p className="text-sm">{t("oidc.googleOpenText")}</p>
                </Notice>
              )}
              <OptionGroups
                section="oidc"
                hide={["oidc.issuer", "oidc.client_id", "oidc.client_secret"]}
              />
            </>
          )}
        </>
      )}
    </>
  );
}

function TestProvider({ issuer }: { issuer: string }) {
  const { t } = useI18n();
  const test = api.config.testProvider.useMutation();
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <Button
        variant="outline"
        disabled={!issuer || test.isPending}
        onClick={() => test.mutate({ issuer })}
      >
        {test.isPending && <Loader2 className="animate-spin" />}
        {t("oidc.test")}
      </Button>
      {test.data?.ok && (
        <p
          role="status"
          className="text-success flex items-center gap-2 font-medium"
        >
          <Check className="size-4" />
          {t("oidc.found")}
        </p>
      )}
      {test.data && !test.data.ok && (
        <p role="alert" className="text-destructive min-w-0 flex-1 basis-60">
          {test.data.message}
        </p>
      )}
    </div>
  );
}
