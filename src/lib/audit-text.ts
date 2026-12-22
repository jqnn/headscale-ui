type Event = { action: string; target: string | null; detail: string | null };

const TEXT: Record<string, (target: string, detail: string) => string> = {
  login: () => "hat sich angemeldet",
  "account.create": (t) => `hat das Konto ${t} angelegt`,
  "account.delete": (t) => `hat das Konto ${t} entfernt`,
  "account.password": () => "hat das eigene Passwort geändert",
  "account.update": (t) => `hat das Konto ${t} geändert`,
  "config.apply": (t, d) =>
    d === "applied" || d === "saved"
      ? `hat die config.yaml geändert: ${t}`
      : `wollte die config.yaml ändern, Headscale startete damit nicht: ${t}`,
  "dns.records": (_, d) => `hat die eigenen Namen geändert (${d})`,
  "headscale.connect": (t) => `hat Headscale verbunden: ${t}`,
  "headscale.restart": (_, d) =>
    d ? `wollte Headscale neu starten: ${d}` : "hat Headscale neu gestartet",
  "key.create": (t, d) =>
    `hat einen Schlüssel erstellt: ${t}${d ? ` (${d})` : ""}`,
  "key.renew": () => "hat den API-Schlüssel der Oberfläche erneuert",
  "key.revoke": (t) => `hat einen Schlüssel gesperrt: ${t}`,
  "node.approve": (t) => `hat ${t} zugelassen`,
  "node.delete": (t) => `hat ${t} entfernt`,
  "node.expiry": (t, d) =>
    d === "nie"
      ? `hat den Ablauf von ${t} abgeschaltet`
      : `hat den Ablauf von ${t} auf ${new Date(d).toLocaleDateString("de")} gesetzt`,
  "node.logout": (t) => `hat ${t} abgemeldet`,
  "node.register": (t, d) => `hat ${t} für ${d} hinzugefügt`,
  "node.rename": (t, d) => `hat ${t} in ${d} umbenannt`,
  "node.routes": (t, d) => `hat die Freigaben von ${t} geändert: ${d}`,
  "node.tags": (t, d) => `hat ${t} gekennzeichnet: ${d.replace(/tag:/g, "")}`,
  "node.update": (t) => `hat Tailscale auf ${t} aktualisiert`,
  "policy.move": () => "hat die Zugriffsregeln in die Datenbank übernommen",
  "policy.save": () => "hat die Zugriffsregeln geändert",
  "sso.save": (_, d) => `hat die Anmeldung an der Oberfläche geändert: ${d}`,
  "user.create": (t) => `hat ${t} angelegt`,
  "user.delete": (t) => `hat ${t} entfernt`,
  "user.rename": (t, d) => `hat ${t} in ${d} umbenannt`,
};

export const auditText = ({ action, target, detail }: Event): string =>
  TEXT[action]?.(target ?? "", detail ?? "") ??
  [action, target, detail].filter(Boolean).join(" ");
