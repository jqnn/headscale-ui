"use client";

import { ChevronDown, Mail, Smartphone, Webhook } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "~/components/ui/collapsible";
import { HIDDEN } from "~/lib/config/document";
import { NEWS_KINDS, type NewsKind } from "~/lib/news";
import { EMAIL, isWebAddress, NTFY_TOPIC, problemWith } from "~/lib/validate";
import { api, type RouterInputs, type RouterOutputs } from "~/trpc/react";
import { Confirm } from "../app/confirm";
import { CodeLine } from "../app/copy-button";
import { FormDialog, TextField, Toggle } from "../app/form-dialog";
import { Loaded } from "../app/loaded";
import { Notice, Page, PageHeader, Section } from "../app/page";
import { RowsSkeleton } from "../app/skeletons";
import { BACK } from "./section-page";

type Channels = RouterOutputs["notifications"]["get"]["channels"];
type Name = keyof Channels;
type Edit = RouterInputs["notifications"]["save"];
type Value<N extends Name> = Extract<Edit, { name: N }>["value"];

const NTFY = "https://ntfy.sh";
const ICONS = { ntfy: Smartphone, email: Mail, webhook: Webhook };
const NAMES = Object.keys(ICONS) as Name[];

const hostOf = (url: string) => (URL.canParse(url) ? new URL(url).host : url);

/** Where messages of this kind go, in a few words. */
function targetOf(name: Name, channels: Channels) {
  const { ntfy, email, webhook } = channels;
  if (name === "ntfy") return ntfy && `${hostOf(ntfy.server)}/${ntfy.topic}`;
  if (name === "email") return email?.to.join(", ");
  // The rest of the address often contains a key.
  return webhook && hostOf(webhook.url);
}

export function NotificationsPage() {
  const { t, ago } = useI18n();
  const utils = api.useUtils();
  const query = api.notifications.get.useQuery();
  const remove = api.notifications.remove.useMutation({
    onSuccess: () => utils.notifications.get.invalidate(),
  });
  const [editing, setEditing] = useState<Name | null>(null);
  const [removing, setRemoving] = useState<Name | null>(null);
  const channels = query.data?.channels ?? {};
  const active = NAMES.some((name) => channels[name]);
  return (
    <Page>
      <PageHeader
        back={BACK}
        title={t("nav.notifications")}
        description={t("notifications.text")}
      />
      <Loaded
        query={query}
        loading={t("notifications.loading")}
        failed={t("notifications.failed")}
        skeleton={<RowsSkeleton className="py-3.5" />}
      >
        {({ failure, lastSent, kinds }) => (
          <>
            {failure && (
              <div className="mb-6">
                <Notice tone="error">
                  <p className="font-semibold">
                    {t("notifications.lastFailed", { when: ago(failure.at) })}
                  </p>
                  <p className="text-sm whitespace-pre-line">{failure.text}</p>
                </Notice>
              </div>
            )}
            <Section title={t("notifications.where")}>
              <ul className="divide-y">
                {NAMES.map((name) => {
                  const Icon = ICONS[name];
                  const target = targetOf(name, channels);
                  return (
                    <li
                      key={name}
                      className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5"
                    >
                      <Icon
                        aria-hidden
                        className="text-muted-foreground size-5 shrink-0"
                      />
                      <div className="min-w-0 flex-1 basis-52">
                        <p className="font-medium">
                          {t(`notifications.${name}.title`)}
                        </p>
                        <p className="text-muted-foreground text-sm wrap-anywhere">
                          {target ?? t(`notifications.${name}.text`)}
                        </p>
                      </div>
                      {target && (
                        <Button
                          variant="ghost"
                          onClick={() => setRemoving(name)}
                        >
                          {t("notifications.stop")}
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        aria-label={`${t(`notifications.${name}.title`)}: ${
                          target ? t("common.change") : t("notifications.setUp")
                        }`}
                        onClick={() => setEditing(name)}
                      >
                        {target ? t("common.change") : t("notifications.setUp")}
                      </Button>
                    </li>
                  );
                })}
              </ul>
              {active && (
                <p className="text-muted-foreground mt-2 text-sm">
                  {lastSent
                    ? t("notifications.lastSent", { when: ago(lastSent) })
                    : t("notifications.notYet")}
                </p>
              )}
            </Section>
            {active && <Kinds saved={kinds} />}
          </>
        )}
      </Loaded>
      {editing === "ntfy" && (
        <NtfyDialog saved={channels.ntfy} onClose={() => setEditing(null)} />
      )}
      {editing === "email" && (
        <EmailDialog saved={channels.email} onClose={() => setEditing(null)} />
      )}
      {editing === "webhook" && (
        <WebhookDialog
          saved={channels.webhook}
          onClose={() => setEditing(null)}
        />
      )}
      <Confirm
        open={removing !== null}
        onOpenChange={() => setRemoving(null)}
        title={t("notifications.stopAsk")}
        confirm={t("notifications.stop")}
        onConfirm={async () => {
          if (removing) await remove.mutateAsync({ name: removing });
        }}
      >
        {t("notifications.stopText")}
      </Confirm>
    </Page>
  );
}

function Kinds({ saved }: { saved: NewsKind[] }) {
  const { t } = useI18n();
  const utils = api.useUtils();
  const save = api.notifications.setKinds.useMutation({
    scope: { id: "notification-kinds" },
    meta: { undone: true },
    onSuccess: () => utils.notifications.get.invalidate(),
  });
  const kinds = save.isPending ? save.variables : saved;
  return (
    <Section title={t("notifications.about")}>
      <div className="space-y-4">
        {NEWS_KINDS.map((kind) => (
          <Toggle
            key={kind}
            id={`kind-${kind}`}
            label={t(`notifications.kinds.${kind}.name`)}
            help={t(`notifications.kinds.${kind}.text`)}
            checked={kinds.includes(kind)}
            onChange={(on) =>
              save.mutate(
                NEWS_KINDS.filter((k) => (k === kind ? on : kinds.includes(k))),
              )
            }
          />
        ))}
      </div>
    </Section>
  );
}

function useSave() {
  const { t } = useI18n();
  const utils = api.useUtils();
  const save = api.notifications.save.useMutation({
    onSuccess: () => {
      toast.success(t("notifications.saved"));
      return utils.notifications.get.invalidate();
    },
  });
  return (edit: Edit) => save.mutateAsync(edit);
}

/**
 * Field for something that the browser only gets to know as dots. What is saved
 * only counts for the server it was entered for.
 */
function SecretField({
  value,
  saved,
  onValue,
  help,
  ...props
}: Omit<React.ComponentProps<typeof TextField>, "value" | "problem"> & {
  value: string | undefined;
  saved: string | undefined;
}) {
  const { t } = useI18n();
  return (
    <TextField
      {...props}
      type="password"
      autoComplete="new-password"
      help={saved ? t("notifications.keepSecret") : help}
      value={value === HIDDEN ? "" : (value ?? "")}
      onValue={(next) => onValue(next || (saved ?? ""))}
    />
  );
}

/** Nobody should be able to guess it: the topic is all it takes to read. */
const randomTopic = () =>
  `headscale-${Array.from(crypto.getRandomValues(new Uint8Array(14)), (n) =>
    (n % 36).toString(36),
  ).join("")}`;

function NtfyDialog({
  saved,
  onClose,
}: {
  saved?: Value<"ntfy">;
  onClose: () => void;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const save = useSave();
  const [form, setForm] = useState<Value<"ntfy">>(
    () => saved ?? { server: NTFY, topic: randomTopic() },
  );
  const set = (patch: Partial<Value<"ntfy">>) => setForm({ ...form, ...patch });
  const problems = {
    server: problemWith(
      form.server.trim(),
      isWebAddress,
      "errors.httpUrl",
      i18n,
    ),
    topic: problemWith(form.topic.trim(), NTFY_TOPIC, "errors.topic", i18n),
  };
  const foreign = hostOf(form.server) === hostOf(NTFY);
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={t("notifications.ntfy.title")}
      description={t("notifications.testHint")}
      submit={t("notifications.save")}
      disabled={
        !form.server || !form.topic || !!problems.server || !!problems.topic
      }
      onSubmit={() =>
        save({
          name: "ntfy",
          value: { ...form, token: form.token || undefined },
        })
      }
    >
      <ol className="list-decimal space-y-3 pl-5">
        <li>{t("notifications.ntfy.install")}</li>
        <li>
          <p className="mb-2">{t("notifications.ntfy.subscribe")}</p>
          <CodeLine text={form.topic} label={t("notifications.ntfy.copy")} />
          {!foreign && (
            <p className="text-muted-foreground mt-2 text-sm">
              {t("notifications.ntfy.other", { server: form.server })}
            </p>
          )}
        </li>
      </ol>
      {foreign && (
        <p className="text-muted-foreground text-sm">
          {t("notifications.ntfy.public", { host: hostOf(form.server) })}
        </p>
      )}
      <Collapsible defaultOpen={!foreign}>
        <CollapsibleTrigger className="group flex items-center gap-1.5 rounded-md font-medium">
          {t("notifications.ntfy.own")}
          <ChevronDown className="text-muted-foreground size-4 transition-transform group-data-open:rotate-180" />
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-4 pt-3">
          <TextField
            id="ntfy-server"
            label={t("notifications.ntfy.server")}
            type="url"
            problem={problems.server}
            value={form.server}
            onValue={(server) => set({ server })}
          />
          <TextField
            id="ntfy-topic"
            label={t("notifications.ntfy.topic")}
            autoCapitalize="none"
            problem={problems.topic}
            value={form.topic}
            onValue={(topic) => set({ topic })}
          />
          <SecretField
            id="ntfy-token"
            label={t("notifications.ntfy.token")}
            help={t("notifications.ntfy.tokenHelp")}
            saved={form.server.trim() === saved?.server ? saved.token : ""}
            value={form.token}
            onValue={(token) => set({ token })}
          />
        </CollapsibleContent>
      </Collapsible>
    </FormDialog>
  );
}

const addresses = (text: string) => text.split(/[\s,;]+/).filter(Boolean);

function EmailDialog({
  saved,
  onClose,
}: {
  saved?: Value<"email">;
  onClose: () => void;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const save = useSave();
  const [form, setForm] = useState({
    to: saved?.to.join(", ") ?? "",
    host: saved?.host ?? "",
    port: String(saved?.port ?? 587),
    user: saved?.user ?? "",
    password: saved?.password ?? "",
    from: saved?.from ?? "",
  });
  const set = (patch: Partial<typeof form>) => setForm({ ...form, ...patch });
  const user = form.user.trim();
  // With most providers, the username is the address.
  const from = form.from.trim() || (EMAIL.test(user) ? user : "");
  const problems = {
    to: problemWith(
      form.to.trim(),
      (text) => addresses(text).every((address) => EMAIL.test(address)),
      "errors.email",
      i18n,
    ),
    from: problemWith(form.from.trim(), EMAIL, "errors.email", i18n),
  };
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={t("notifications.email.title")}
      description={t("notifications.testHint")}
      submit={t("notifications.save")}
      disabled={
        !form.to.trim() ||
        !form.host.trim() ||
        !Number(form.port) ||
        !from ||
        !!problems.to ||
        !!problems.from
      }
      onSubmit={() =>
        save({
          name: "email",
          value: {
            to: addresses(form.to),
            host: form.host.trim(),
            port: Number(form.port),
            user: user || undefined,
            password: form.password || undefined,
            from,
          },
        })
      }
    >
      <TextField
        id="mail-to"
        label={t("notifications.email.to")}
        help={t("notifications.email.toHelp")}
        problem={problems.to}
        inputMode="email"
        autoCapitalize="none"
        value={form.to}
        onValue={(to) => set({ to })}
      />
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_7rem]">
        <TextField
          id="mail-host"
          label={t("notifications.email.host")}
          placeholder="smtp.example.com"
          autoCapitalize="none"
          value={form.host}
          onValue={(host) => set({ host })}
        />
        <TextField
          id="mail-port"
          label={t("notifications.email.port")}
          inputMode="numeric"
          value={form.port}
          onValue={(port) => set({ port: port.replace(/\D/g, "") })}
        />
      </div>
      <TextField
        id="mail-user"
        label={t("notifications.email.user")}
        autoCapitalize="none"
        autoComplete="off"
        value={form.user}
        onValue={(user) => set({ user })}
      />
      <SecretField
        id="mail-password"
        label={t("notifications.email.password")}
        saved={form.host.trim() === saved?.host ? saved.password : ""}
        value={form.password}
        onValue={(password) => set({ password })}
      />
      <TextField
        id="mail-from"
        label={t("notifications.email.from")}
        problem={problems.from}
        inputMode="email"
        autoCapitalize="none"
        placeholder={from || "headscale@example.com"}
        value={form.from}
        onValue={(from) => set({ from })}
      />
    </FormDialog>
  );
}

function WebhookDialog({
  saved,
  onClose,
}: {
  saved?: Value<"webhook">;
  onClose: () => void;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const save = useSave();
  const [url, setUrl] = useState(saved?.url ?? "");
  const problem = problemWith(url.trim(), isWebAddress, "errors.httpUrl", i18n);
  return (
    <FormDialog
      open
      onOpenChange={onClose}
      title={t("notifications.webhook.title")}
      description={t("notifications.testHint")}
      submit={t("notifications.save")}
      disabled={!url.trim() || !!problem}
      onSubmit={() => save({ name: "webhook", value: { url: url.trim() } })}
    >
      <TextField
        id="webhook-url"
        label={t("notifications.webhook.url")}
        help={t("notifications.webhook.help")}
        type="url"
        placeholder="https://gotify.example.com/message?token=…"
        problem={problem}
        value={url}
        onValue={setUrl}
      />
    </FormDialog>
  );
}
