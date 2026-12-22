export type JoinOptions = {
  os: "linux" | "macos" | "windows";
  hostname: string;
  exitNode: boolean;
  routes: string[];
  ssh: boolean;
  acceptRoutes: boolean;
};

/** Der Befehl, mit dem ein Gerät ohne Rückfrage beitritt. */
export function joinCommand(o: JoinOptions, url: string, key: string): string {
  return [
    o.os === "linux" ? "sudo tailscale up" : "tailscale up",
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

/** Zieht den Schlüssel aus Link, Befehl oder nacktem Schlüssel. */
export function authIdFrom(text: string): string | null {
  return (
    /hskey-authreq-[A-Za-z0-9_-]+/.exec(text)?.[0] ??
    /(?:\/register\/|--(?:key|auth-id)[= ])([A-Za-z0-9_-]{20,})/.exec(
      text,
    )?.[1] ??
    (/^[A-Za-z0-9_-]{20,}$/.test(text.trim()) ? text.trim() : null)
  );
}
