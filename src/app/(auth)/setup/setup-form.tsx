"use client";

import { Check, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useI18n } from "~/i18n";
import { FormError, TextField } from "~/components/app/form-dialog";
import { Loaded } from "~/components/app/loaded";
import { Notice } from "~/components/app/page";
import { RestartProgress } from "~/components/config/restart-progress";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { isPassword, isWebAddress, problemWith } from "~/lib/validate";
import { api, type RouterOutputs } from "~/trpc/react";

export function SetupForm({
  step,
  dataDir,
}: {
  step: "account" | "connect";
  dataDir: string;
}) {
  return step === "account" ? (
    <AccountStep dataDir={dataDir} />
  ) : (
    <ConnectStep />
  );
}

function AccountStep({ dataDir }: { dataDir: string }) {
  const i18n = useI18n();
  const { t } = i18n;
  const router = useRouter();
  const [form, setForm] = useState({ code: "", username: "", password: "" });
  const create = api.setup.createAdmin.useMutation({
    meta: { quiet: true },
    onSuccess: () => router.refresh(),
  });
  const field = (name: keyof typeof form) => ({
    id: name,
    value: form[name],
    onValue: (value: string) => setForm({ ...form, [name]: value }),
    required: true,
  });
  const problems = {
    username: problemWith(
      form.username.trim(),
      (name) => name.length >= 2,
      "errors.usernameShort",
      i18n,
    ),
    password: problemWith(
      form.password,
      isPassword,
      "errors.passwordShort",
      i18n,
    ),
  };

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        create.mutate(form);
      }}
    >
      <div>
        <p className="text-muted-foreground text-sm">
          {t("setup.step", { step: 1 })}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("setup.accountTitle")}
        </h1>
        <p className="text-muted-foreground mt-1">{t("setup.accountText")}</p>
      </div>
      {create.error && <FormError error={create.error} />}
      <TextField
        {...field("code")}
        label={t("setup.code")}
        help={t.rich("setup.codeHelp", {
          path: `${dataDir}/setup-code`,
          code: (c) => <code className="font-mono text-[0.8125rem]">{c}</code>,
        })}
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus
      />
      <TextField
        {...field("username")}
        label={t("common.username")}
        problem={problems.username}
        autoComplete="username"
        autoCapitalize="none"
      />
      <TextField
        {...field("password")}
        label={t("common.password")}
        help={t("common.passwordHint")}
        problem={problems.password}
        type="password"
        autoComplete="new-password"
      />
      <Button
        size="lg"
        className="w-full"
        busy={create.isPending || create.isSuccess}
        disabled={!!problems.username || !!problems.password}
      >
        {t("setup.createAccount")}
      </Button>
    </form>
  );
}

function ConnectStep() {
  const { t } = useI18n();
  const finish = useFinish();
  const [elsewhere, setElsewhere] = useState(false);
  const begin = api.setup.begin.useMutation({
    meta: { quiet: true },
    onSuccess: ({ connected }) => connected && finish(),
  });
  const waiting = begin.data?.connected === false;
  const probe = api.setup.probe.useQuery(undefined, {
    // The file exists as soon as it is written, but the form has to stay.
    enabled: !begin.isPending,
    refetchInterval: ({ state }) =>
      waiting && !state.data?.found ? 3000 : false,
  });
  const fresh =
    begin.isPending ||
    begin.data?.connected ||
    (!!probe.data?.canBegin && !probe.data.found && !elsewhere);
  return (
    <div className="space-y-5">
      <div>
        <p className="text-muted-foreground text-sm">
          {t("setup.step", { step: 2 })}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">
          {t(fresh ? "setup.beginTitle" : "setup.connectTitle")}
        </h1>
        {fresh && (
          <p className="text-muted-foreground mt-1">{t("setup.beginText")}</p>
        )}
      </div>
      <Loaded
        query={probe}
        loading={t("setup.searching")}
        failed={t("failure.setup")}
        skeleton={
          <div className="space-y-5">
            <p className="text-muted-foreground">{t("setup.searching")}</p>
            <Skeleton className="block h-9.5 rounded-[9px]" />
            <Skeleton className="block h-24 rounded-[9px]" />
          </div>
        }
      >
        {(probe) =>
          fresh ? (
            <BeginForm
              probe={probe}
              begin={begin}
              onElsewhere={() => setElsewhere(true)}
            />
          ) : (
            <div className="space-y-5">
              {waiting && !probe.found && (
                <Notice tone="warning">
                  <p>{t("setup.written")}</p>
                  <p className="text-sm">{begin.data?.waiting}</p>
                </Notice>
              )}
              <ConnectForm key={probe.found?.url} probe={probe} />
            </div>
          )
        }
      </Loaded>
    </div>
  );
}

/** Leads into the interface, which knows about the connection from now on. */
function useFinish() {
  const router = useRouter();
  return () => {
    router.push("/");
    router.refresh();
  };
}

type Probe = RouterOutputs["setup"]["probe"];

/** Headscale has no config.yaml yet, so this interface writes the first one. */
function BeginForm({
  probe,
  begin,
  onElsewhere,
}: {
  probe: Probe;
  begin: ReturnType<typeof api.setup.begin.useMutation>;
  onElsewhere: () => void;
}) {
  const i18n = useI18n();
  const { t } = i18n;
  const [serverUrl, setServerUrl] = useState("");
  const [baseDomain, setBaseDomain] = useState("tailnet.internal");
  const problem = problemWith(
    serverUrl.trim(),
    isWebAddress,
    "errors.httpUrl",
    i18n,
  );
  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        begin.mutate({ serverUrl, baseDomain });
      }}
    >
      {begin.error && <FormError error={begin.error} />}
      <TextField
        id="serverUrl"
        label={t("setup.serverUrl")}
        help={t("setup.serverUrlHelp")}
        problem={problem}
        type="url"
        required
        autoFocus
        placeholder="https://headscale.example.com"
        value={serverUrl}
        onValue={setServerUrl}
      />
      <TextField
        id="baseDomain"
        label={t("setup.baseDomain")}
        help={t("setup.baseDomainHelp", {
          name: `laptop.${baseDomain.trim() || "tailnet.internal"}`,
        })}
        required
        autoCapitalize="none"
        spellCheck={false}
        value={baseDomain}
        onValue={setBaseDomain}
      />
      {probe.control === "none" && (
        <ul className="border-t pt-4">
          <Finding ok={false}>{t("setup.restartMissing")}</Finding>
        </ul>
      )}
      {begin.isPending && <RestartProgress />}
      <Button
        size="lg"
        className="w-full"
        busy={begin.isPending || begin.isSuccess}
        disabled={!!problem}
      >
        {t("setup.begin")}
      </Button>
      <p className="text-muted-foreground text-sm">
        {t.rich("setup.elsewhere", {
          button: (c) => (
            <button
              type="button"
              className="text-foreground underline underline-offset-4"
              onClick={onElsewhere}
            >
              {c}
            </button>
          ),
        })}
      </p>
    </form>
  );
}

function ConnectForm({ probe }: { probe: Probe }) {
  const i18n = useI18n();
  const { t } = i18n;
  const [url, setUrl] = useState(probe.found?.url ?? probe.fixedUrl ?? "");
  const [apiKey, setApiKey] = useState("");
  const [manual, setManual] = useState(!probe.canCreateKey);
  const problem = problemWith(url.trim(), isWebAddress, "errors.httpUrl", i18n);
  const connect = api.setup.connect.useMutation({
    meta: { quiet: true },
    onSuccess: useFinish(),
  });

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        connect.mutate({
          url: url.trim(),
          apiKey: manual ? apiKey : undefined,
        });
      }}
    >
      {connect.error && <FormError error={connect.error} />}
      <TextField
        id="url"
        label={t("setup.url")}
        help={
          url === probe.found?.url && (
            <span className="text-success flex items-center gap-1.5">
              <Check aria-hidden className="size-4 shrink-0" />
              {t("setup.found", {
                version: probe.found.version.replace(/^v/, ""),
              })}
            </span>
          )
        }
        problem={problem}
        type="url"
        required
        readOnly={probe.fixedUrl !== null}
        placeholder="http://headscale:8080"
        value={url}
        onValue={setUrl}
      />

      {manual ? (
        <TextField
          id="apiKey"
          label={t("accounts.apiKey")}
          help={t.rich("setup.keyHelp", {
            code: (c) => (
              <code className="font-mono text-[0.8125rem]">{c}</code>
            ),
          })}
          type="password"
          autoComplete="off"
          required
          value={apiKey}
          onValue={setApiKey}
        />
      ) : (
        <p className="text-muted-foreground">
          {t.rich("setup.keyAuto", {
            button: (c) => (
              <button
                type="button"
                className="text-foreground underline underline-offset-4"
                onClick={() => setManual(true)}
              >
                {c}
              </button>
            ),
          })}
        </p>
      )}

      <ul className="space-y-2 border-t pt-4">
        <Finding ok={probe.config.state === "ok"}>
          {probe.config.state === "ok"
            ? t("setup.configOk")
            : probe.config.state === "readonly"
              ? t("setup.configReadonly")
              : t("setup.configMissing", { path: probe.config.path })}
        </Finding>
        <Finding ok={probe.control !== "none"}>
          {probe.control !== "none"
            ? t("setup.restartOk")
            : t("setup.restartMissing")}
        </Finding>
      </ul>

      <Button
        size="lg"
        className="w-full"
        busy={connect.isPending || connect.isSuccess}
        disabled={!!problem}
      >
        {t("setup.connect")}
      </Button>
    </form>
  );
}

function Finding({ ok, children }: { ok: boolean; children: React.ReactNode }) {
  return (
    <li className="flex gap-2.5 text-sm">
      {ok ? (
        <Check className="text-success mt-0.5 size-4 shrink-0" />
      ) : (
        <TriangleAlert className="text-warning mt-0.5 size-4 shrink-0" />
      )}
      <span className="min-w-0">{children}</span>
    </li>
  );
}
