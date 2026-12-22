import {
  HardDrive,
  House,
  Laptop,
  Monitor,
  Router,
  Server,
  Smartphone,
  Tablet,
  Tv,
  type LucideIcon,
} from "lucide-react";
import { createElement } from "react";

import { useI18n } from "~/i18n";
import type { HsNode } from "~/lib/headscale-types";
import { cn } from "~/lib/utils";

/**
 * Up to 0.29 Headscale does not reveal the operating system. The name usually
 * gives enough away, otherwise the neutral icon stays.
 */
const HINTS: [RegExp, LucideIcon][] = [
  [/iphone|phone|handy|telefon|pixel|galaxy|android/, Smartphone],
  [/ipad|tablet/, Tablet],
  [/tv|fernseher|shield/, Tv],
  [/home-?assistant|hass/, House],
  [/nas|synology|qnap|storage|backup/, HardDrive],
  [/router|gateway|openwrt|opnsense|pfsense|fritz/, Router],
  [/laptop|macbook|thinkpad|notebook|book|framework/, Laptop],
  [/pc|desktop|workstation|imac|tower/, Monitor],
];

function iconOf(node: HsNode): LucideIcon {
  const name = `${node.name} ${node.hostname}`.toLowerCase();
  const hint = HINTS.find(([pattern]) => pattern.test(name));
  if (hint) return hint[1];
  const os = node.os?.toLowerCase() ?? "";
  if (/ios|android/.test(os)) return Smartphone;
  if (os.includes("tvos")) return Tv;
  if (/macos|windows/.test(os)) return Monitor;
  return node.owner ? Monitor : Server;
}

export function NodeIcon({
  node,
  className,
}: {
  node: HsNode;
  className?: string;
}) {
  return createElement(iconOf(node), {
    className: cn("size-[1.125rem]", className),
    strokeWidth: 1.8,
    "aria-hidden": true,
  });
}

export function OnlineDot({
  online,
  className,
}: {
  online: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  return (
    <span
      className={cn(
        "border-background box-content size-2 rounded-full border-2",
        online ? "bg-success" : "bg-control",
        className,
      )}
    >
      <span className="sr-only">
        {online ? t("device.online") : t("device.offline")}
      </span>
    </span>
  );
}
