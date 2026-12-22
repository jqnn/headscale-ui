<img src="assets/icon.svg" width="64" height="64" alt="">

# headscale-ui

Eine Weboberfläche für [Headscale](https://headscale.net), die ohne Handbuch verständlich ist. Geräte, Personen, Zugriffsregeln, DNS, Anmeldung über einen Identity Provider und jede weitere Einstellung der `config.yaml` lassen sich direkt im Browser ändern.

![Geräteliste mit geöffnetem Gerät](docs/screenshots/geraete.png)

## Was sie kann

- **Geräte:** hinzufügen mit fertigem Befehl, umbenennen, Tags, Netze und Exit-Nodes freigeben, Ablauf, abmelden, entfernen. Ab Headscale 0.30 auch neue Geräte bestätigen und Clients aktualisieren.
- **Zugriff:** Regeln als Sätze statt JSON, mit Vorschau, wer danach was erreicht. Dazu eine Karte des Netzes, Gruppen, Tags, SSH und der Text für alles Übrige.
- **Namen & DNS:** MagicDNS, DNS-Anbieter, eigene Namen, Split-DNS, Suchdomains.
- **Anmeldung:** OIDC ein- und ausschalten, mit Vorlagen für gängige Anbieter und einem Test vor dem Übernehmen.
- **Alle übrigen Einstellungen:** Server, HTTPS, Relays, Adressbereiche, Datenbank, Protokoll. Und die `config.yaml` als Text.

Änderungen an der `config.yaml` siehst du vorher als Diff. Headscale prüft sie und startet neu. Startet es damit nicht, kommt der alte Stand von selbst zurück, samt Begründung. Kommentare in der Datei bleiben erhalten, frühere Stände liegen im Verlauf.

![Karte: was ein Gerät erreicht](docs/screenshots/karte.png)

Unterstützt werden Headscale 0.29 und 0.30 (geprüft mit 0.29.8 und 0.30.0-beta.1, auch das Update dazwischen).

## Starten mit Docker

Voraussetzung ist eine funktionierende `config.yaml` für Headscale.

```sh
cp compose.example.yaml compose.yaml   # Pfade anpassen
docker compose up -d --build
docker compose logs ui                 # zeigt den Einrichtungscode
```

Öffne <http://127.0.0.1:3000>, gib den Code ein und lege dein Konto an. Den API-Schlüssel erstellt die Oberfläche selbst.

Der Zugriff auf den Docker-Socket entspricht Root-Rechten auf dem Host. Wer das nicht möchte, lässt ihn weg und setzt `HEADSCALE_CONTROL=none`. Dann speichert die Oberfläche Änderungen, und du startest Headscale selbst neu. Den API-Schlüssel trägst du in dem Fall bei der Einrichtung von Hand ein.

## Starten ohne Docker

Braucht [Bun](https://bun.sh) und Node.js ab 20.

```sh
bun install
cp .env.example .env                   # Pfade und Neustart-Befehl anpassen
mkdir -p data
bun run build
bun run db:migrate
bun run start
```

Der Benutzer der Oberfläche braucht Schreibrechte auf die `config.yaml` und ihren Ordner, und er muss Headscale neu starten dürfen, zum Beispiel über eine enge `sudo`-Regel für genau diesen einen Befehl.

## Headscale von 0.29 auf 0.30 aktualisieren

0.30 benennt viele Einstellungen um und startet mit einer `config.yaml` von 0.29 nicht. Die Oberfläche stellt sie um:

1. Öffne auf 0.29 **Zugriff** und **Namen & DNS**. Steht dort ein Hinweis auf 0.30, behebe ihn zuerst.
2. Sichere die Datenbank von Headscale. 0.30 baut sie um, zurück zu 0.29 geht es danach nur mit der Sicherung.
3. Tausche das Image oder das Programm. Headscale startet jetzt noch nicht.
4. Klicke in der Oberfläche auf **Umstellung ansehen** und dann auf **Übernehmen**.

![Die Umstellung der config.yaml als Diff](docs/screenshots/update-0.30.png)

Werte und Kommentare bleiben erhalten. Wo 0.30 etwas anderes voreinstellt, schreibt die Umstellung den bisherigen Wert ausdrücklich in die Datei. Nicht erfasst sind `HEADSCALE_…`-Variablen am Headscale-Container: Alte Namen übergeht 0.30 mit einer Warnung im Protokoll. Benenne sie selbst um, vor allem `HEADSCALE_OIDC_ALLOWED_USERS` in `HEADSCALE_OIDC_ALLOWED_EMAILS`.

## Umgebungsvariablen

| Variable                             | Bedeutung                                                              | Voreinstellung               |
| ------------------------------------ | ---------------------------------------------------------------------- | ---------------------------- |
| `DATABASE_URL`                       | SQLite-Datei der Oberfläche                                            | im Image `file:/data/ui.db`  |
| `DATA_DIR`                           | Ablage für den Schlüssel, der Geheimnisse verschlüsselt                | `./data`, im Image `/data`   |
| `APP_URL`                            | Öffentliche Adresse der Oberfläche                                     | aus der Anfrage              |
| `HEADSCALE_URL`                      | Adresse von Headscale aus Sicht der Oberfläche                         | wird gesucht                 |
| `HEADSCALE_API_KEY`                  | Fester API-Schlüssel                                                   | wird erstellt                |
| `HEADSCALE_CONFIG_PATH`              | `config.yaml` aus Sicht der Oberfläche                                 | `/etc/headscale/config.yaml` |
| `HEADSCALE_CONFIG_PATH_IN_HEADSCALE` | Dieselbe Datei aus Sicht von Headscale, falls anders                   | wie oben                     |
| `HEADSCALE_CONTROL`                  | `docker`, `command` oder `none`                                        | `none`                       |
| `HEADSCALE_CONTAINER`                | Name des Containers                                                    | `headscale`                  |
| `DOCKER_SOCKET`                      | Pfad zum Docker-Socket                                                 | `/var/run/docker.sock`       |
| `HEADSCALE_RESTART_COMMAND`          | Neustart-Befehl für `command`                                          |                              |
| `HEADSCALE_LOG_COMMAND`              | Gibt die letzten Protokollzeilen aus, damit Startfehler erklärt werden |                              |
| `HEADSCALE_BINARY`                   | Pfad zum `headscale`-Programm für die Prüfung vor dem Neustart         |                              |

## Gut zu wissen

- **Sprache:** Deutsch oder Englisch, je nach Spracheinstellung des Browsers. Passt keine davon, erscheint Englisch.
- **HTTPS:** Stell die Oberfläche nie ohne HTTPS ins Internet. Der Proxy davor muss `X-Forwarded-Proto` und `X-Forwarded-Host` setzen, oder du setzt `APP_URL`. Erlaube Antwortzeiten von mindestens 90 Sekunden, weil eine Änderung auf den Neustart von Headscale wartet.
- **Zwei Arten von Anmeldung:** Konten dieser Oberfläche und Personen im Netz sind getrennt. Beide können denselben Identity Provider nutzen. Trag dafür dort zusätzlich `<Adresse der Oberfläche>/api/auth/callback` als Weiterleitungsadresse ein.
- **Regeln in einer Datei:** Steht `policy.mode` auf `file`, kann Headscale die Regeln über die API nicht ändern. Die Oberfläche bietet dann an, sie in die Datenbank zu übernehmen.
- **`HEADSCALE_…`-Variablen am Headscale-Container** überschreiben die `config.yaml`. Dort gesetzte Werte lassen sich hier nicht ändern.
- **Headscale spricht selbst HTTPS:** Stell zuerst `HEADSCALE_URL` auf die `https://`-Adresse um, für die das Zertifikat gilt, und schalte HTTPS danach in der Oberfläche ein. Sonst erreicht sie Headscale nach dem Neustart nicht und nimmt die Änderung zurück.
- **Tailscale auf Geräten aktualisieren:** Das geht ab Headscale 0.30, wenn das Gerät es erlaubt: `sudo tailscale set --auto-update`.
- **Sicherung:** Sichere `DATA_DIR` als Ganzes. Ohne `secret.key` sind gespeicherter API-Schlüssel und Verlauf nicht mehr lesbar.

## Entwickeln

```sh
bun run dev      # http://localhost:3000
bun run check    # ESLint, TypeScript und Tests
```

Ein Tag veröffentlicht das Docker-Image für `amd64` und `arm64` als `ghcr.io/jqnn/headscale-ui:0.1.0` und `:latest`. Vorabversionen wie `v0.2.0-beta.1` lassen `latest` unverändert. Der unveröffentlichte Stand von `main` erscheint alle 4 Stunden ab 0 Uhr als `:nightly`, sofern sich etwas geändert hat.

```sh
git tag v0.1.0 && git push origin v0.1.0
```

T3-Stack mit Next.js, tRPC, Prisma (SQLite), Tailwind CSS und shadcn/ui. Die Einstellungen von Headscale stehen in `src/lib/config/catalog.ts`; eine neue Option ist dort ein Eintrag, dazu kommen ihre Texte unter `options` in jeder Sprache.

Alle Texte stehen in `src/i18n/messages`. Eine weitere Sprache braucht dort eine Datei wie `en.ts`, einen Eintrag in `messages/index.ts` und einen in `src/i18n/config.ts`. Fehlende Texte meldet `bun run check`.
