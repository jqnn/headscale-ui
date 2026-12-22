"use client";

import { Check, Loader2, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useI18n } from "~/i18n";
import { Notice } from "~/components/app/page";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Skeleton } from "~/components/ui/skeleton";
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
  const { t } = useI18n();
  const router = useRouter();
  const [form, setForm] = useState({ code: "", username: "", password: "" });
  const create = api.setup.createAdmin.useMutation({
    meta: { quiet: true },
    onSuccess: () => router.refresh(),
  });
  const field = (name: keyof typeof form) => ({
    id: name,
    value: form[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm({ ...form, [name]: e.target.value }),
    required: true,
  });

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
      {create.error && <Notice tone="error">{create.error.message}</Notice>}
      <div className="space-y-1.5">
        <label htmlFor="code" className="font-medium">
          {t("setup.code")}
        </label>
        <Input
          {...field("code")}
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
        />
        <p className="text-muted-foreground text-sm">
          {t.rich("setup.codeHelp", {
            path: `${dataDir}/setup-code`,
            code: (c) => (
              <code className="font-mono text-[0.8125rem]">{c}</code>
            ),
          })}
        </p>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="username" className="font-medium">
          {t("common.username")}
        </label>
        <Input
          {...field("username")}
          autoComplete="username"
          autoCapitalize="none"
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="password" className="font-medium">
          {t("common.password")}
        </label>
        <Input
          {...field("password")}
          type="password"
          autoComplete="new-password"
          minLength={10}
        />
        <p className="text-muted-foreground text-sm">
          {t("common.passwordHint")}
        </p>
      </div>
      <Button
        size="lg"
        className="w-full"
        disabled={create.isPending || create.isSuccess}
      >
        {create.isPending && <Loader2 className="animate-spin" />}
        {t("setup.createAccount")}
      </Button>
    </form>
  );
}

function ConnectStep() {
  const { t } = useI18n();
  const probe = api.setup.probe.useQuery();
  return (
    <div className="space-y-5">
      <div>
        <p className="text-muted-foreground text-sm">
          {t("setup.step", { step: 2 })}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight">
          {t("setup.connectTitle")}
        </h1>
      </div>
      {probe.data ? (
        <ConnectForm probe={probe.data} />
      ) : probe.error ? (
        <Notice tone="error">{probe.error.message}</Notice>
      ) : (
        <div className="space-y-3" aria-label={t("setup.searching")}>
          <Skeleton className="h-10" />
          <Skeleton className="h-24" />
        </div>
      )}
    </div>
  );
}

function ConnectForm({ probe }: { probe: RouterOutputs["setup"]["probe"] }) {
  const { t } = useI18n();
  const router = useRouter();
  const [url, setUrl] = useState(probe.found?.url ?? "");
  const [apiKey, setApiKey] = useState("");
  const [manual, setManual] = useState(!probe.canCreateKey);
  const connect = api.setup.connect.useMutation({
    meta: { quiet: true },
    onSuccess: () => {
      router.push("/devices");
      router.refresh();
    },
  });

  return (
    <form
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        connect.mutate({ url, apiKey: manual ? apiKey : undefined });
      }}
    >
      {connect.error && <Notice tone="error">{connect.error.message}</Notice>}
      <div className="space-y-1.5">
        <label htmlFor="url" className="font-medium">
          {t("setup.url")}
        </label>
        <Input
          id="url"
          type="url"
          required
          readOnly={probe.fixedUrl}
          placeholder="http://headscale:8080"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        {url === probe.found?.url && (
          <p className="text-success text-sm">
            {t("setup.found", {
              version: probe.found.version.replace(/^v/, ""),
            })}
          </p>
        )}
      </div>

      {manual ? (
        <div className="space-y-1.5">
          <label htmlFor="apiKey" className="font-medium">
            {t("accounts.apiKey")}
          </label>
          <Input
            id="apiKey"
            type="password"
            autoComplete="off"
            required
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
          />
          <p className="text-muted-foreground text-sm">
            {t.rich("setup.keyHelp", {
              code: (c) => (
                <code className="font-mono text-[0.8125rem]">{c}</code>
              ),
            })}
          </p>
        </div>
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
        disabled={connect.isPending || connect.isSuccess}
      >
        {connect.isPending && <Loader2 className="animate-spin" />}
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
