"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { useI18n } from "~/i18n";
import { FormError, TextField } from "~/components/app/form-dialog";
import { Button } from "~/components/ui/button";
import { basePath } from "~/lib/base-path";
import { api } from "~/trpc/react";

export function LoginForm({
  sso,
  error,
}: {
  sso: boolean;
  error: string | null;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const login = api.auth.login.useMutation({
    meta: { quiet: true },
    onSuccess: () => {
      router.push("/");
      router.refresh();
    },
  });
  const problem = login.error ?? (error ? { message: error } : null);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">
        {t("login.title")}
      </h1>
      {problem && <FormError error={problem} />}
      {sso && (
        <>
          <Button asChild size="lg" className="w-full">
            <a href={`${basePath}/api/auth/login`}>{t("login.withProvider")}</a>
          </Button>
          <p className="text-muted-foreground text-center text-sm">
            {t("login.orPassword")}
          </p>
        </>
      )}
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          login.mutate({ username, password });
        }}
      >
        <TextField
          id="username"
          label={t("common.username")}
          autoComplete="username"
          autoCapitalize="none"
          autoFocus={!sso}
          required
          value={username}
          onValue={setUsername}
        />
        <TextField
          id="password"
          label={t("common.password")}
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onValue={setPassword}
        />
        <Button
          type="submit"
          size="lg"
          variant={sso ? "outline" : "default"}
          className="w-full"
          busy={login.isPending || login.isSuccess}
        >
          {t("login.title")}
        </Button>
      </form>
    </div>
  );
}
