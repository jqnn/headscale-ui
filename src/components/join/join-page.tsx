"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, useSyncExternalStore } from "react";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { authIdFrom, joinCommand, PLATFORMS, platformOf } from "~/lib/join";
import { api, type RouterOutputs } from "~/trpc/react";
import { CodeLine, CopyButton } from "../app/copy-button";
import { FormError, FormRow, TextField } from "../app/form-dialog";
import { Message } from "../app/frame";
import { Loaded } from "../app/loaded";
import { Notice } from "../app/page";
import { QrCode } from "../app/qr-code";
import { Line } from "../app/skeletons";
import {
  CheckMark,
  ComputerSteps,
  PhoneSteps,
  WaitingForDevice,
} from "../nodes/join-steps";

type Invite = NonNullable<RouterOutputs["join"]["open"]>;

/** What an invitation leads to. Whoever opens it needs no account. */
export function JoinPage() {
  const { t } = useI18n();
  // Behind the #, so only the browser knows it.
  const token = useSyncExternalStore(
    (notify) => {
      window.addEventListener("hashchange", notify);
      return () => window.removeEventListener("hashchange", notify);
    },
    () => window.location.hash.slice(1),
    () => null,
  );
  const { client } = api.useUtils();
  const query = useQuery({
    queryKey: ["join", token],
    queryFn: () => client.join.open.mutate({ token: token! }),
    enabled: token !== null,
    // The number of places is asked for anew once a device is in.
    staleTime: Infinity,
  });
  return (
    <div data-wide>
      <Loaded
        query={query}
        loading={t("join.loading")}
        failed={t("join.failed")}
        skeleton={
          <div aria-hidden className="space-y-3">
            <Line className="h-7 w-40" />
            <Line className="w-full" />
            <Line className="w-3/4" />
          </div>
        }
      >
        {(invite) =>
          invite ? (
            <Guide
              key={token}
              token={token!}
              invite={invite}
              onAgain={query.refetch}
            />
          ) : (
            <Message title={t("join.invalid")}>{t("join.invalidText")}</Message>
          )
        }
      </Loaded>
    </div>
  );
}

function Guide({
  token,
  invite,
  onAgain,
}: {
  token: string;
  invite: Invite;
  onAgain: () => Promise<unknown>;
}) {
  const { t, text } = useI18n();
  const [platform, setPlatform] = useState(() =>
    platformOf(navigator.userAgent, navigator.maxTouchPoints),
  );
  const [joined, setJoined] = useState<{ device: string | null } | null>(null);

  if (joined)
    return (
      <div role="status" className="space-y-4">
        <h1 className="flex items-center gap-3 text-2xl font-semibold tracking-tight">
          <CheckMark />
          {t("join.done")}
        </h1>
        <p className="wrap-anywhere">
          {joined.device
            ? t("join.doneText", { device: joined.device })
            : t("join.doneUnnamed")}
        </p>
        {invite.left > 1 && (
          <Button
            variant="outline"
            onClick={async () => {
              await onAgain();
              setJoined(null);
            }}
          >
            {t("join.another")}
          </Button>
        )}
      </div>
    );
  if (invite.left <= 0)
    return (
      <Message title={t("join.full")}>
        {t("join.fullText", { n: invite.devices })}
      </Message>
    );

  const steps = { token, url: invite.url, onJoined: setJoined };
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">
          {t("join.title", { name: invite.name })}
        </h1>
        <p className="text-muted-foreground mt-1.5 wrap-anywhere">
          {t("join.text", { host: hostOf(invite.url) })}
        </p>
      </div>
      <FormRow label={t("join.guide")} htmlFor="platform">
        <Select
          value={platform}
          onValueChange={(next) => setPlatform(next as typeof platform)}
        >
          <SelectTrigger id="platform" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PLATFORMS.map((p) => (
              <SelectItem key={p} value={p}>
                {text(`join.${p}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormRow>
      {platform === "ios" || platform === "android" ? (
        <Phone os={platform} {...steps} />
      ) : (
        <Computer os={platform} {...steps} />
      )}
      <section className="flex items-center gap-5 border-t pt-6">
        <QrCode
          text={window.location.href}
          label={t("invite.qr")}
          className="size-32 shrink-0 max-sm:hidden"
        />
        <div className="space-y-3">
          <div>
            <h2 className="font-medium">{t("join.other")}</h2>
            <p className="text-muted-foreground text-sm">
              {t("join.otherText")}{" "}
              <span className="max-sm:hidden">{t("join.scan")} </span>
              {t("join.left", { n: invite.left })}
            </p>
          </div>
          <CopyButton
            withText
            size="sm"
            text={window.location.href}
            label={t("join.copyLink")}
          />
        </div>
      </section>
    </div>
  );
}

const hostOf = (url: string) => (URL.canParse(url) ? new URL(url).host : url);

type Steps = {
  token: string;
  url: string;
  onJoined: (result: { device: string | null }) => void;
};

function Computer({
  os,
  token,
  url,
  onJoined,
}: Steps & { os: "windows" | "macos" | "linux" }) {
  const { t } = useI18n();
  const { client } = api.useUtils();
  const ask = api.join.key.useMutation({ meta: { quiet: true } });
  const given = ask.data;
  const { data: progress } = useQuery({
    queryKey: ["join", token, given?.id],
    queryFn: () => client.join.progress.mutate({ token, id: given!.id }),
    enabled: !!given,
    refetchInterval: ({ state }) =>
      !state.data || state.data.state === "waiting" ? 3000 : false,
  });
  useEffect(() => {
    if (progress?.state === "joined") onJoined({ device: progress.device });
  }, [progress, onJoined]);
  const gone = progress?.state === "gone";
  return (
    <div className="space-y-5">
      <ComputerSteps options={{ os, exitNode: false, routes: [] }}>
        {given && !gone ? (
          <>
            <p className="text-muted-foreground">{t("join.paste")}</p>
            <CodeLine
              label={t("addDevice.copyConnect")}
              text={joinCommand(
                {
                  os,
                  hostname: "",
                  exitNode: false,
                  routes: [],
                  ssh: false,
                  acceptRoutes: false,
                },
                url,
                given.key,
              )}
            />
          </>
        ) : (
          <>
            {gone && <Notice tone="warning">{t("join.gone")}</Notice>}
            {ask.error && <FormError error={ask.error} />}
            <Button
              busy={ask.isPending}
              onClick={() => ask.mutate({ token, slot: browserSlot() })}
            >
              {t("join.show")}
            </Button>
          </>
        )}
      </ComputerSteps>
      {given && !gone && <WaitingForDevice url={url} />}
    </div>
  );
}

function Phone({
  os,
  token,
  url,
  onJoined,
}: Steps & { os: "ios" | "android" }) {
  const { t } = useI18n();
  const [request, setRequest] = useState("");
  const register = api.join.register.useMutation({
    meta: { quiet: true },
    onSuccess: onJoined,
  });
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        register.mutate({ token, request });
      }}
    >
      <PhoneSteps os={os} url={url} />
      {register.error && <FormError error={register.error} />}
      <TextField
        id="request"
        label={t("addDevice.appCommand")}
        help={t("join.sso")}
        problem={
          request.trim() && !authIdFrom(request) ? t("errors.noAuthId") : null
        }
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        value={request}
        onValue={setRequest}
      />
      <Button
        size="lg"
        className="w-full"
        busy={register.isPending}
        disabled={!authIdFrom(request)}
      >
        {t("join.connect")}
      </Button>
    </form>
  );
}

const SLOT = "headscale-ui.join";
/** Applies when the browser does not let us store anything. */
let memory = "";

/** So that opening the link again does not cost a second place. */
function browserSlot(): string {
  try {
    memory = localStorage.getItem(SLOT) ?? memory;
  } catch {}
  // Without HTTPS there is no crypto.randomUUID.
  memory ||= Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  try {
    localStorage.setItem(SLOT, memory);
  } catch {}
  return memory;
}
