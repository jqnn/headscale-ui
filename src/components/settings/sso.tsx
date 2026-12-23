"use client";

import { ChevronDown } from "lucide-react";
import { useState } from "react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "~/components/ui/collapsible";
import { Input } from "~/components/ui/input";
import { Switch } from "~/components/ui/switch";
import { HIDDEN } from "~/lib/config/document";
import { ROLES } from "~/lib/roles";
import { isWebAddress, problemWith } from "~/lib/validate";
import { api, type RouterOutputs } from "~/trpc/react";
import { CodeLine } from "../app/copy-button";
import { FormDialog, FormRow, TextField } from "../app/form-dialog";
import { Loaded } from "../app/loaded";
import { Section } from "../app/page";
import { Line } from "../app/skeletons";
import { useDraft } from "../config/draft";
import { MapInput } from "../config/list-input";
import { RoleSelect } from "./role-select";

type SsoState = RouterOutputs["auth"]["sso"];
type Settings = SsoState["settings"];

const ENDPOINTS = [
  "authorization",
  "token",
  "userinfo",
  "jwks",
  "endSession",
] as const;

/** Sign-in to this interface with the identity provider. */
export function Sso() {
  const { t } = useI18n();
  const query = api.auth.sso.useQuery();
  if (query.data) return <SsoSection sso={query.data} />;
  return (
    <Section title={t("nav.oidc")}>
      <Loaded
        query={query}
        loading={t("config.loading")}
        failed={t("failure.sso")}
        skeleton={
          <p>
            <Line className="w-72 max-w-full" />
          </p>
        }
      >
        {() => null}
      </Loaded>
    </Section>
  );
}

function SsoSection({ sso }: { sso: SsoState }) {
  const { t } = useI18n();
  const utils = api.useUtils();
  const save = api.auth.saveSso.useMutation({
    meta: { undone: true },
    onSuccess: () => utils.auth.sso.invalidate(),
  });
  const [open, setOpen] = useState(false);
  const { settings } = sso;
  return (
    <Section
      title={<label htmlFor="sso-on">{t("nav.oidc")}</label>}
      description={
        sso.enabled && settings.autoCreate
          ? t("accounts.ssoTextAuto", {
              role: t(`roles.${settings.defaultRole}.name`),
            })
          : t("accounts.ssoText")
      }
      action={
        <Switch
          id="sso-on"
          checked={save.isPending ? save.variables.enabled : sso.enabled}
          onCheckedChange={(on) =>
            on ? setOpen(true) : save.mutate({ ...settings, enabled: false })
          }
        />
      }
    >
      {sso.enabled && (
        <div className="flex flex-wrap items-center gap-4">
          <p className="min-w-0 flex-1 basis-60 wrap-anywhere">
            {sso.ready
              ? settings.useHeadscale
                ? t("accounts.ssoShared")
                : t("accounts.ssoOwn", { issuer: settings.issuer })
              : t("accounts.ssoIncomplete")}
          </p>
          <Button variant="outline" onClick={() => setOpen(true)}>
            {t("common.change")}
          </Button>
        </div>
      )}
      {open && (
        <SsoDialog
          sso={sso}
          onClose={() => setOpen(false)}
          onSave={(next) => save.mutateAsync({ ...next, enabled: true })}
        />
      )}
    </Section>
  );
}

function SsoDialog({
  sso,
  onClose,
  onSave,
}: {
  sso: SsoState;
  onClose: () => void;
  onSave: (next: Settings) => Promise<unknown>;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const address = (value: string) =>
    problemWith(value.trim(), isWebAddress, "errors.httpUrl", i18n);
  const draft = useDraft();
  const initial = sso.settings;
  const available =
    !!draft.get<string>("oidc.issuer") && !draft.isChanged("oidc.issuer");
  const [form, setForm] = useState({
    ...initial,
    useHeadscale: initial.useHeadscale && available,
  });
  const set = (patch: Partial<Settings>) => setForm({ ...form, ...patch });
  const secretFile = form.clientSecret.startsWith("file:");
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={t("nav.oidc")}
      description={t("accounts.ssoRedirect")}
      submit={sso.enabled ? t("common.save") : t("accounts.enable")}
      className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
      disabled={
        (!form.useHeadscale &&
          (!(form.issuer && form.clientId && form.clientSecret) ||
            !!address(form.issuer))) ||
        ENDPOINTS.some((name) => address(form.endpoints[name]))
      }
      onSubmit={() => onSave(form)}
    >
      <CodeLine text={sso.redirectUri} label={t("common.copyAddress")} />
      <Toggle
        id="sso-shared"
        label={t("accounts.ssoUseShared")}
        help={available ? undefined : t("accounts.ssoNone")}
        checked={form.useHeadscale}
        disabled={!available}
        onChange={(useHeadscale) => set({ useHeadscale })}
      />
      {!form.useHeadscale && (
        <>
          <TextField
            id="sso-issuer"
            label={t("accounts.issuer")}
            problem={address(form.issuer)}
            type="url"
            placeholder="https://login.example.com"
            value={form.issuer}
            onValue={(issuer) => set({ issuer })}
          />
          <FormRow label={t("accounts.clientId")} htmlFor="sso-client">
            <Input
              id="sso-client"
              value={form.clientId}
              onChange={(e) => set({ clientId: e.target.value })}
            />
          </FormRow>
          <FormRow
            label={t("accounts.clientSecret")}
            htmlFor="sso-secret"
            help={
              initial.clientSecret
                ? t("accounts.keepSecret")
                : t("accounts.secretHelp")
            }
          >
            <Input
              id="sso-secret"
              type={secretFile ? "text" : "password"}
              autoComplete="new-password"
              value={form.clientSecret === HIDDEN ? "" : form.clientSecret}
              onChange={(e) =>
                set({ clientSecret: e.target.value || initial.clientSecret })
              }
            />
          </FormRow>
        </>
      )}
      <Toggle
        id="sso-create"
        label={t("accounts.autoCreate")}
        help={t(
          form.useHeadscale
            ? "accounts.autoCreateShared"
            : "accounts.autoCreateOwn",
        )}
        checked={form.autoCreate}
        onChange={(autoCreate) => set({ autoCreate })}
      />
      {form.autoCreate && (
        <FormRow
          label={t("accounts.defaultRole")}
          htmlFor="sso-role"
          help={t(`roles.${form.defaultRole}.text`)}
        >
          <RoleSelect
            id="sso-role"
            roles={ROLES.filter((role) => role !== "owner")}
            value={form.defaultRole}
            onChange={(defaultRole) => set({ defaultRole })}
          />
        </FormRow>
      )}
      <Collapsible>
        <CollapsibleTrigger className="group flex items-center gap-1.5 rounded-md font-medium">
          {t("addDevice.more")}
          <ChevronDown className="text-muted-foreground size-4 transition-transform group-data-open:rotate-180" />
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-4 pt-3">
          <FormRow
            label={t("accounts.roleClaim")}
            htmlFor="sso-role-claim"
            help={t("accounts.roleClaimHelp")}
          >
            <Input
              id="sso-role-claim"
              autoCapitalize="none"
              placeholder="groups"
              value={form.roleClaim}
              onChange={(e) => set({ roleClaim: e.target.value })}
            />
          </FormRow>
          <Toggle
            id="sso-signout"
            label={t("accounts.signOutToo")}
            help={t("accounts.signOutTooHelp")}
            checked={form.signOut}
            onChange={(signOut) => set({ signOut })}
          />
          {form.signOut && (
            <CodeLine text={sso.signOutUri} label={t("common.copyAddress")} />
          )}
          <FormRow
            label={t("accounts.scope")}
            htmlFor="sso-scope"
            help={t("accounts.scopeHelp")}
          >
            <Input
              id="sso-scope"
              autoCapitalize="none"
              placeholder="openid profile email"
              value={form.scope}
              onChange={(e) => set({ scope: e.target.value })}
            />
          </FormRow>
          <FormRow label={t("accounts.params")} help={t("accounts.paramsHelp")}>
            <MapInput
              label={t("accounts.params")}
              value={form.params}
              onChange={(params) =>
                set({ params: params as Record<string, string> })
              }
            />
          </FormRow>
          <fieldset className="space-y-3">
            <legend className="font-medium">{t("accounts.endpoints")}</legend>
            <p className="text-muted-foreground text-sm">
              {t("accounts.endpointsHelp")}
            </p>
            {ENDPOINTS.map((name) => (
              <TextField
                key={name}
                id={`sso-${name}`}
                label={t(`accounts.endpoint.${name}`)}
                problem={address(form.endpoints[name])}
                type="url"
                value={form.endpoints[name]}
                onValue={(value) =>
                  set({ endpoints: { ...form.endpoints, [name]: value } })
                }
              />
            ))}
          </fieldset>
        </CollapsibleContent>
      </Collapsible>
    </FormDialog>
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
        <span className="font-medium">{label}</span>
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
