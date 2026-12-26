"use client";

import { Check, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

import { useI18n } from "~/i18n";
import type { JoinOptions } from "~/lib/join";
import { CodeLine } from "../app/copy-button";

function External({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <a
      className="text-foreground underline underline-offset-3"
      href={href}
      target="_blank"
      rel="noreferrer"
    >
      {children}
    </a>
  );
}

/** What has to be done on a computer, up to the command itself. */
export function ComputerSteps({
  options,
  children,
}: {
  options: Pick<JoinOptions, "os" | "exitNode" | "routes">;
  /** The last step: the command, or how to get it. */
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  const forwarding =
    options.os === "linux" && (options.exitNode || options.routes.length > 0);
  return (
    <ol className="space-y-4">
      <li className="space-y-2">
        <p className="font-medium">{t("addDevice.install")}</p>
        {options.os === "linux" ? (
          <CodeLine
            label={t("addDevice.copyInstall")}
            text="curl -fsSL https://tailscale.com/install.sh | sh"
          />
        ) : (
          <p className="text-muted-foreground">
            {t.rich("addDevice.download", {
              os: options.os,
              link: (c) => (
                <External href="https://tailscale.com/download">{c}</External>
              ),
            })}
          </p>
        )}
      </li>
      {forwarding && (
        <li className="space-y-2">
          <p className="font-medium">{t("addDevice.forwarding")}</p>
          <CodeLine
            label={t("addDevice.copyForwarding")}
            text={
              "printf 'net.ipv4.ip_forward = 1\\nnet.ipv6.conf.all.forwarding = 1\\n' | sudo tee /etc/sysctl.d/99-tailscale.conf && sudo sysctl -p /etc/sysctl.d/99-tailscale.conf"
            }
          />
        </li>
      )}
      <li className="space-y-2">
        <p className="font-medium">
          {t("addDevice.connect", { step: forwarding ? 3 : 2 })}
        </p>
        {children}
      </li>
    </ol>
  );
}

const STORES = {
  ios: "https://apps.apple.com/app/tailscale/id1470499037",
  android: "https://play.google.com/store/apps/details?id=com.tailscale.ipn",
};

/** The app signs in by itself and ends up on a page with a command. */
export function PhoneSteps({
  os,
  url,
}: {
  os: keyof typeof STORES;
  url: string;
}) {
  const { t } = useI18n();
  return (
    <ol className="space-y-4">
      <li>
        <p className="font-medium">
          {t.rich("addDevice.appInstall", {
            os,
            link: (c) => <External href={STORES[os]}>{c}</External>,
          })}
        </p>
      </li>
      <li className="space-y-2">
        <p className="font-medium">{t("addDevice.appServer")}</p>
        <p className="text-muted-foreground">
          {t("addDevice.appServerText", { os })}
        </p>
        <CodeLine text={url} label={t("common.copyAddress")} />
      </li>
      <li className="space-y-2">
        <p className="font-medium">{t("addDevice.appSignIn")}</p>
        <p className="text-muted-foreground">{t("addDevice.appSignInText")}</p>
      </li>
    </ol>
  );
}

/** After this time something has probably gone wrong on the device. */
const LONG = 45_000;

export function WaitingForDevice({ url }: { url: string }) {
  const { t } = useI18n();
  const [long, setLong] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLong(true), LONG);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div role="status" className="text-muted-foreground border-t pt-4">
      <p className="flex items-center gap-2.5">
        <Loader2 className="size-4 shrink-0 animate-spin" />
        {t("addDevice.waitingFor")}
      </p>
      {long && (
        <p className="mt-1 pl-6.5 text-sm wrap-anywhere">
          {t("addDevice.waitingLong", { url })}
        </p>
      )}
    </div>
  );
}

export function CheckMark() {
  return (
    <span className="bg-success text-background grid size-6 shrink-0 place-items-center rounded-full">
      <Check className="size-4" />
    </span>
  );
}
