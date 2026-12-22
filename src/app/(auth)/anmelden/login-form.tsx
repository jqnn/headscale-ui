"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Notice } from "~/components/app/page";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { api } from "~/trpc/react";

export function LoginForm({
  sso,
  error,
}: {
  sso: boolean;
  error: string | null;
}) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const login = api.auth.login.useMutation({
    meta: { quiet: true },
    onSuccess: () => {
      router.push("/geraete");
      router.refresh();
    },
  });
  const message = login.error?.message ?? error;

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">Anmelden</h1>
      {message && <Notice tone="error">{message}</Notice>}
      {sso && (
        <>
          <Button asChild size="lg" className="w-full">
            <a href="/api/auth/login">Mit Identity Provider anmelden</a>
          </Button>
          <p className="text-muted-foreground text-center text-sm">
            oder mit Passwort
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
        <div className="space-y-1.5">
          <label htmlFor="username" className="font-medium">
            Benutzername
          </label>
          <Input
            id="username"
            autoComplete="username"
            autoCapitalize="none"
            autoFocus={!sso}
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <label htmlFor="password" className="font-medium">
            Passwort
          </label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <Button
          type="submit"
          size="lg"
          variant={sso ? "outline" : "default"}
          className="w-full"
          disabled={login.isPending || login.isSuccess}
        >
          {login.isPending && <Loader2 className="animate-spin" />}
          Anmelden
        </Button>
      </form>
    </div>
  );
}
