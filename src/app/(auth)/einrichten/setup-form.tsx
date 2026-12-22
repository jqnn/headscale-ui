"use client";

import { Check, Loader2, TriangleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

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
        <p className="text-muted-foreground text-sm">Schritt 1 von 2</p>
        <h1 className="text-2xl font-semibold tracking-tight">
          Lege dein Konto an
        </h1>
        <p className="text-muted-foreground mt-1">
          Mit diesem Konto verwaltest du Headscale.
        </p>
      </div>
      {create.error && <Notice tone="error">{create.error.message}</Notice>}
      <div className="space-y-1.5">
        <label htmlFor="code" className="font-medium">
          Einrichtungscode
        </label>
        <Input
          {...field("code")}
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
        />
        <p className="text-muted-foreground text-sm">
          Er steht im Protokoll dieser Oberfläche und in der Datei{" "}
          <code className="font-mono text-[0.8125rem]">
            {dataDir}/setup-code
          </code>
          .
        </p>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="username" className="font-medium">
          Benutzername
        </label>
        <Input
          {...field("username")}
          autoComplete="username"
          autoCapitalize="none"
        />
      </div>
      <div className="space-y-1.5">
        <label htmlFor="password" className="font-medium">
          Passwort
        </label>
        <Input
          {...field("password")}
          type="password"
          autoComplete="new-password"
          minLength={10}
        />
        <p className="text-muted-foreground text-sm">Mindestens 10 Zeichen.</p>
      </div>
      <Button
        size="lg"
        className="w-full"
        disabled={create.isPending || create.isSuccess}
      >
        {create.isPending && <Loader2 className="animate-spin" />}
        Konto anlegen
      </Button>
    </form>
  );
}

function ConnectStep() {
  const probe = api.setup.probe.useQuery();
  return (
    <div className="space-y-5">
      <div>
        <p className="text-muted-foreground text-sm">Schritt 2 von 2</p>
        <h1 className="text-2xl font-semibold tracking-tight">
          Verbinde Headscale
        </h1>
      </div>
      {probe.data ? (
        <ConnectForm probe={probe.data} />
      ) : probe.error ? (
        <Notice tone="error">{probe.error.message}</Notice>
      ) : (
        <div className="space-y-3" aria-label="Suche nach Headscale">
          <Skeleton className="h-10" />
          <Skeleton className="h-24" />
        </div>
      )}
    </div>
  );
}

function ConnectForm({ probe }: { probe: RouterOutputs["setup"]["probe"] }) {
  const router = useRouter();
  const [url, setUrl] = useState(probe.found?.url ?? "");
  const [apiKey, setApiKey] = useState("");
  const [manual, setManual] = useState(!probe.canCreateKey);
  const connect = api.setup.connect.useMutation({
    meta: { quiet: true },
    onSuccess: () => {
      router.push("/geraete");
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
          Adresse von Headscale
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
            Headscale {probe.found.version.replace(/^v/, "")} gefunden.
          </p>
        )}
      </div>

      {manual ? (
        <div className="space-y-1.5">
          <label htmlFor="apiKey" className="font-medium">
            API-Schlüssel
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
            Erstelle ihn auf dem Server mit{" "}
            <code className="font-mono text-[0.8125rem]">
              headscale apikeys create --expiration 365d
            </code>{" "}
            (ab 0.30:{" "}
            <code className="font-mono text-[0.8125rem]">
              headscale api keys create -e 365d
            </code>
            ).
          </p>
        </div>
      ) : (
        <p className="text-muted-foreground">
          Den API-Schlüssel erstellt die Oberfläche selbst.{" "}
          <button
            type="button"
            className="text-foreground underline underline-offset-4"
            onClick={() => setManual(true)}
          >
            Eigenen eintragen
          </button>
        </p>
      )}

      <ul className="space-y-2 border-t pt-4">
        <Finding ok={probe.config.state === "ok"}>
          {probe.config.state === "ok"
            ? "Die config.yaml lässt sich bearbeiten."
            : probe.config.state === "readonly"
              ? "Die config.yaml ist nur lesbar. Einstellungen kannst du ansehen, aber nicht ändern."
              : `Unter ${probe.config.path} liegt keine config.yaml. DNS, Anmeldung und andere Einstellungen bleiben gesperrt.`}
        </Finding>
        <Finding ok={probe.control !== "none"}>
          {probe.control !== "none"
            ? "Headscale lässt sich von hier neu starten."
            : "Neustarts sind nicht eingerichtet. Nach Änderungen startest du Headscale selbst neu."}
        </Finding>
      </ul>

      <Button
        size="lg"
        className="w-full"
        disabled={connect.isPending || connect.isSuccess}
      >
        {connect.isPending && <Loader2 className="animate-spin" />}
        Verbinden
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
