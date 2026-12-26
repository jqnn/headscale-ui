export type JoinOptions = {
  os: "linux" | "macos" | "windows";
  hostname: string;
  exitNode: boolean;
  routes: string[];
  ssh: boolean;
  acceptRoutes: boolean;
};

const PROGRAM = {
  linux: "sudo tailscale",
  // The app does not make the command known to the terminal by itself.
  macos: "/Applications/Tailscale.app/Contents/MacOS/Tailscale",
  windows: "tailscale",
};

/** The command with which a device joins without a prompt. */
export function joinCommand(o: JoinOptions, url: string, key: string): string {
  return [
    `${PROGRAM[o.os]} up`,
    `--login-server=${url}`,
    `--auth-key=${key}`,
    o.hostname && `--hostname=${o.hostname}`,
    o.routes.length > 0 && `--advertise-routes=${o.routes.join(",")}`,
    o.exitNode && "--advertise-exit-node",
    o.acceptRoutes && "--accept-routes",
    o.ssh && o.os !== "windows" && "--ssh",
  ]
    .filter(Boolean)
    .join(" ");
}

/** Extracts the key from a link, a command or the bare key. */
export function authIdFrom(text: string): string | null {
  return (
    /hskey-authreq-[A-Za-z0-9_-]+/.exec(text)?.[0] ??
    /(?:\/register\/|--(?:key|auth-id)[= ])([A-Za-z0-9_-]{20,})/.exec(
      text,
    )?.[1] ??
    (/^[A-Za-z0-9_-]{20,}$/.test(text.trim()) ? text.trim() : null)
  );
}

/** What the steps depend on. */
export const PLATFORMS = [
  "ios",
  "android",
  "windows",
  "macos",
  "linux",
] as const;
export type Platform = (typeof PLATFORMS)[number];

/** From what the browser says about itself. */
export function platformOf(userAgent: string, touchPoints: number): Platform {
  if (/iphone|ipad|ipod/i.test(userAgent)) return "ios";
  // Chromebooks get Tailscale from the Play Store as well.
  if (/android|\bcros\b/i.test(userAgent)) return "android";
  if (/windows/i.test(userAgent)) return "windows";
  // An iPad claims to be a Mac, but no Mac has a touchscreen.
  if (/mac/i.test(userAgent)) return touchPoints > 1 ? "ios" : "macos";
  return "linux";
}
