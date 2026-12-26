"use client";

import { useState } from "react";
import { toast } from "sonner";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { useFieldError } from "~/hooks/use-field-error";
import { atLeast, type Generation } from "~/lib/headscale-types";
import { authIdFrom } from "~/lib/join";
import { personName } from "~/lib/nodes";
import { strings, type Policy } from "~/lib/policy/model";
import { api } from "~/trpc/react";
import { FieldError } from "../app/failure";
import { FormError } from "../app/form-dialog";
import { Notice, Section } from "../app/page";
import { useCan } from "../app/viewer";
import { useDraft } from "../config/draft";
import { useNetwork } from "./use-policy";

/**
 * With an identity provider, people confirm SSH themselves in the browser.
 * Without one, Headscale waits for a command on the server, or for this.
 */
export function useSshCheck(policy: Policy, generation?: Generation | null) {
  const can = useCan();
  const { get } = useDraft();
  return (
    (can("devices") || can("policy")) &&
    !!generation &&
    atLeast(generation, "0.29") &&
    !get<string>("oidc.issuer") &&
    Array.isArray(policy.ssh) &&
    policy.ssh.some((rule) => rule?.action === "check" && strings(rule.src)[0])
  );
}

export function SshCheck() {
  const { t } = useI18n();
  const { nodes } = useNetwork();
  const quiet = { meta: { quiet: true } };
  const find = api.ssh.request.useMutation(quiet);
  const answer = api.ssh.answer.useMutation(quiet);
  const [text, setText] = useState("");
  const { error, on } = useFieldError(
    text.trim() && !authIdFrom(text) ? t("errors.noAuthId") : null,
  );
  const reset = () => {
    setText("");
    find.reset();
    answer.reset();
  };
  const nameOf = ({ id, name }: { id: string; name: string }) => {
    const owner = nodes.find((n) => n.id === id)?.owner;
    return (
      <strong className="font-semibold wrap-anywhere">
        {owner ? `${name} (${personName(owner)})` : name}
      </strong>
    );
  };
  const reply = (allow: boolean) =>
    answer.mutate(
      { request: text, allow },
      {
        onSuccess: () => {
          toast.success(t(allow ? "sshCheck.allowed" : "sshCheck.rejected"));
          reset();
        },
      },
    );
  const failed = answer.error ?? find.error;
  return (
    <Section
      className="mt-8"
      title={t("sshCheck.title")}
      description={t("sshCheck.text")}
    >
      <div className="space-y-4">
        {failed && <FormError error={failed} />}
        {find.data ? (
          <Notice
            action={
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  busy={answer.isPending && !answer.variables.allow}
                  disabled={answer.isPending}
                  onClick={() => reply(false)}
                >
                  {t("sshCheck.reject")}
                </Button>
                <Button
                  busy={answer.isPending && answer.variables.allow}
                  disabled={answer.isPending}
                  onClick={() => reply(true)}
                >
                  {t("common.allow")}
                </Button>
              </div>
            }
          >
            {find.data.source && find.data.destination
              ? t.rich("sshCheck.asks", {
                  source: () => nameOf(find.data.source!),
                  destination: () => nameOf(find.data.destination!),
                })
              : t("sshCheck.unnamed")}
          </Notice>
        ) : (
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (authIdFrom(text)) find.mutate({ request: text });
            }}
          >
            <Input
              aria-label={t("sshCheck.link")}
              placeholder={t("sshCheck.link")}
              autoComplete="off"
              spellCheck={false}
              className="min-w-0 flex-1 basis-64"
              value={text}
              aria-invalid={error !== null}
              {...on}
              onChange={(event) => setText(event.target.value)}
            />
            <Button
              variant="outline"
              busy={find.isPending}
              disabled={!authIdFrom(text)}
            >
              {t("sshCheck.check")}
            </Button>
            {error && <FieldError className="basis-full">{error}</FieldError>}
          </form>
        )}
      </div>
    </Section>
  );
}
