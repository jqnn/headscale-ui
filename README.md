<img src="assets/icon.svg" width="64" height="64" alt="">

# headscale-ui

[![CI](https://github.com/jqnn/headscale-ui/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/jqnn/headscale-ui/actions/workflows/ci.yml)

A self-hosted web interface for [Headscale](https://headscale.net), the open source implementation of the Tailscale control server. Administrators manage devices, users, access rules, DNS, single sign-on, and every other setting in `config.yaml` from the browser. Configuration changes are shown as a diff first, validated, and rolled back automatically if Headscale does not start with them.

![Device list with the details of one device open](docs/screenshots/geraete.png)

> [!NOTE]
> The interface is available in English and German. It follows the language settings of the browser and falls back to English.

## Contents

- [Features](#features)
- [Compatibility](#compatibility)
- [Architecture](#architecture)
- [Installation](#installation)
- [Migrating from another web interface](#migrating-from-another-web-interface)
- [Configuration](#configuration)
- [Security](#security)
- [Operations](#operations)
- [Upgrading Headscale from 0.29 to 0.30](#upgrading-headscale-from-029-to-030)
- [Troubleshooting](#troubleshooting)
- [Development](#development)
- [License](#license)

## Features

| Area               | Capabilities                                                                                                                                                                                    |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Devices**        | Add devices with a ready-made command, rename, tag, approve subnet routes and exit nodes, manage expiry, log out, and remove. With Headscale 0.30, also approve new devices and update clients. |
| **Access control** | Write rules as sentences instead of JSON and preview who can reach what before saving. Includes a network map, groups, tags, SSH rules, and a text editor for everything else.                  |
| **DNS**            | MagicDNS, upstream resolvers, custom records, split DNS, and search domains.                                                                                                                    |
| **Single sign-on** | Configure OIDC for Headscale with templates for Authentik, Keycloak, Google, Microsoft Entra ID, Authelia, and Pocket ID, and test the provider before applying.                                |
| **Server**         | HTTPS, relays (DERP), address ranges, database, and logging, plus the full `config.yaml` as text.                                                                                               |
| **Governance**     | Administrator and read-only roles, an audit log, and a configuration history with diffs and restore.                                                                                            |

![Network map showing what one device can reach](docs/screenshots/karte.png)

### How configuration changes are applied

1. **Review.** The change is shown as a diff of `config.yaml`, with secrets masked. Comments in the file are preserved.
2. **Validate.** headscale-ui checks the values. If it can run the `headscale` binary, Headscale checks the complete file as well.
3. **Apply.** The file is written, Headscale is restarted, and its health endpoint is monitored.
4. **Roll back.** If Headscale does not come back up, the previous file is restored, Headscale is restarted again, and the reason is displayed.

Restart and rollback require `HEADSCALE_CONTROL` to be `docker` or `command`. Migrating the file from 0.29 to 0.30 is the one change that is not rolled back, because Headscale 0.30 cannot start with the old file.

Access rules stored in the database take effect through the Headscale API without a restart.

## Compatibility

| Component   | Supported                                                                                |
| ----------- | ---------------------------------------------------------------------------------------- |
| Headscale   | 0.29 and 0.30. Tested with 0.29.8 and 0.30.0-beta.1, including the upgrade between them. |
| Platforms   | Release images for `linux/amd64` and `linux/arm64`                                       |
| From source | [Bun](https://bun.sh) and Node.js 20 or later                                            |

## Architecture

```mermaid
flowchart LR
    admin[Browser] -->|HTTPS| proxy[Reverse proxy]
    proxy --> ui[headscale-ui]
    ui -->|REST API| hs[Headscale]
    ui -->|reads and writes| config[(config.yaml)]
    hs -->|reads at startup| config
    ui -->|restart, validation, logs| control[Docker socket or commands]
    control --> hs
    ui --> data[(SQLite and secret.key)]
```

headscale-ui is a single service that runs next to Headscale. It keeps its own accounts, sessions, history, and audit log in SQLite, separate from the Headscale database. Run exactly one instance per Headscale server: changes are serialized within the process, so multiple replicas are not supported.

## Installation

You need a working `config.yaml` for Headscale.

### Docker Compose

[`compose.example.yaml`](compose.example.yaml) runs Headscale and headscale-ui together. If Headscale is already running, copy only the `ui` service.

```sh
git clone https://github.com/jqnn/headscale-ui.git
cd headscale-ui
cp compose.example.yaml compose.yaml   # adjust the paths
docker compose up -d --build
docker compose logs ui                 # shows the setup code
```

Open <http://127.0.0.1:3000>, enter the setup code, and create the first administrator account. headscale-ui then creates its own Headscale API key.

To use a release image instead of building from source, replace `build: .` with `image: ghcr.io/jqnn/headscale-ui:<version>`. See [Releases](#releases) for the available tags.

> [!WARNING]
> Access to the Docker socket is equivalent to root access on the host. To run without it, remove the socket mount and set `HEADSCALE_CONTROL=none`. headscale-ui then saves changes, but you restart Headscale yourself, there is no automatic rollback, and you enter the API key manually during setup.

### From source

```sh
git clone https://github.com/jqnn/headscale-ui.git
cd headscale-ui
bun install
cp .env.example .env                   # adjust the paths and the restart command
mkdir -p data
bun run build
bun run db:migrate
bun run start
```

The service user needs:

- write access to `config.yaml` and the directory that contains it
- permission to restart Headscale, for example through a `sudo` rule limited to that one command

### Reverse proxy

Never expose headscale-ui to the internet without HTTPS. Configure the proxy in front of it as follows:

- Set `APP_URL` to the public address. Otherwise, the proxy must set `X-Forwarded-Proto` and `X-Forwarded-Host` itself and overwrite any values sent by clients.
- Allow response times of at least 90 seconds, because applying a change waits for Headscale to restart.

## Migrating from another web interface

Devices, users, keys, and access rules are stored in Headscale, so nothing has to be exported or imported. The [migration guide](docs/migration.md) covers the switch from [headscale-ui by gurucomputing](docs/migration.md#headscale-ui-by-gurucomputing), [HeadscaleUi by simcu](docs/migration.md#headscaleui-by-simcu), [Headplane](docs/migration.md#headplane), and [headscale-admin](docs/migration.md#headscale-admin).

## Configuration

headscale-ui is configured through environment variables. They take precedence over values saved during setup.

### Application

| Variable       | Description                                        | Default                           |
| -------------- | -------------------------------------------------- | --------------------------------- |
| `DATABASE_URL` | SQLite database of headscale-ui                    | `file:/data/ui.db` in the image   |
| `DATA_DIR`     | Directory for the key that encrypts stored secrets | `./data`, or `/data` in the image |
| `APP_URL`      | Public address of headscale-ui                     | Derived from the request          |

### Headscale connection

| Variable                             | Description                                                    | Default                          |
| ------------------------------------ | -------------------------------------------------------------- | -------------------------------- |
| `HEADSCALE_URL`                      | Address at which headscale-ui reaches Headscale                | Detected or entered during setup |
| `HEADSCALE_API_KEY`                  | Fixed API key, which you must rotate yourself                  | Created during setup             |
| `HEADSCALE_CONFIG_PATH`              | Path to `config.yaml` as seen by headscale-ui                  | `/etc/headscale/config.yaml`     |
| `HEADSCALE_CONFIG_PATH_IN_HEADSCALE` | Path to the same file as seen by Headscale, if it is different | `HEADSCALE_CONFIG_PATH`          |

### Headscale control

| Variable                    | Description                                                                        | Default                |
| --------------------------- | ---------------------------------------------------------------------------------- | ---------------------- |
| `HEADSCALE_CONTROL`         | How Headscale is restarted: `docker`, `command`, or `none`                         | `none`                 |
| `HEADSCALE_CONTAINER`       | Container name, for `docker`                                                       | `headscale`            |
| `DOCKER_SOCKET`             | Path to the Docker socket, for `docker`                                            | `/var/run/docker.sock` |
| `HEADSCALE_RESTART_COMMAND` | Restart command, required for `command`                                            |                        |
| `HEADSCALE_LOG_COMMAND`     | Command that prints the latest log lines, used to explain startup failures         |                        |
| `HEADSCALE_BINARY`          | Path to the `headscale` binary, used to validate changes and to create the API key |                        |

See [`.env.example`](.env.example) for a complete example with systemd commands.

## Security

### Authentication and authorization

- **Separate accounts.** headscale-ui accounts are independent of the users in your Headscale network.
- **Roles.** Administrators can change everything. Read-only accounts cannot make changes, view keys, or open the history and audit log.
- **Setup code.** The first administrator account can only be created with the code from the server log.
- **Single sign-on.** Accounts can sign in through OIDC with PKCE, using the same identity provider as Headscale or a different one. Register `<headscale-ui address>/api/auth/callback` as an additional redirect URI. Only accounts that an administrator has created with a matching email address are admitted.
- **Sign-in throttling.** After 10 failed password attempts, an account is locked for up to 10 minutes.

### Data protection

- Passwords are hashed with scrypt. Only SHA-256 hashes of session tokens are stored, and sessions expire after 14 days.
- The Headscale API key, SSO credentials, and saved versions of `config.yaml` are encrypted with AES-256-GCM. The key is stored in `DATA_DIR/secret.key`.
- Secrets in `config.yaml` are masked in the interface and in diffs.

### Reporting a vulnerability

Report vulnerabilities privately as described in the [security policy](SECURITY.md), not in a public issue.

### Deployment recommendations

- Restrict network access to headscale-ui to administrators, for example through your VPN. Keep a second way to reach the server in case the VPN is unavailable.
- Protect `DATA_DIR`. Anyone who can read it can decrypt the stored secrets.
- The container runs as root. Together with the Docker socket, treat it as a privileged service on the host.

## Operations

### Health check

`GET /api/health` returns HTTP 200 while headscale-ui is running. The Docker image uses it as its health check. It does not report the state of Headscale.

### Backup and restore

Back up `DATA_DIR` as a whole. Without `secret.key`, the stored API key and configuration history can no longer be decrypted. With the example Compose file:

```sh
docker compose stop ui
sudo tar czf headscale-ui-backup.tar.gz ui-data
docker compose start ui
```

To restore, stop the service, put the directory back, and start the service again. This backup does not include Headscale: back up its database, keys, and `config.yaml` separately.

### Updating headscale-ui

Create a backup, then update the source and rebuild:

```sh
git pull
docker compose up -d --build
```

If you use a release image, change the version in `compose.yaml` and run `docker compose pull ui && docker compose up -d ui`. The container applies database migrations when it starts.

### Audit log and history

**Settings → History** shows who changed what, and every change made to `config.yaml` through headscale-ui. Administrators can compare and restore earlier versions there. The page lists the latest 200 audit events and 100 configuration changes. Older entries remain in the database.

## Upgrading Headscale from 0.29 to 0.30

Headscale 0.30 renames many settings and does not start with a `config.yaml` from 0.29. headscale-ui migrates the file for you.

> [!IMPORTANT]
> Headscale 0.30 restructures its database on first start. Returning to 0.29 is only possible from a backup.

1. While still on 0.29, open **Access** and **Names & DNS**. Resolve any notice about 0.30 first.
2. Back up the Headscale database.
3. Replace the Headscale image or binary. Headscale does not start yet at this point.
4. In headscale-ui, click **View conversion**, review the diff, and click **Apply**.

![Migration of config.yaml shown as a diff](docs/screenshots/update-0.30.png)

Values and comments are preserved. Where 0.30 has a different default, the migration writes the previous value to the file explicitly.

`HEADSCALE_…` environment variables on the Headscale container are not migrated. Headscale 0.30 ignores the old names and only logs a warning, so rename them yourself. In particular, rename `HEADSCALE_OIDC_ALLOWED_USERS` to `HEADSCALE_OIDC_ALLOWED_EMAILS`.

## Troubleshooting

| Symptom                                          | Cause and solution                                                                                                                          |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| A changed setting has no effect                  | A `HEADSCALE_…` environment variable on the Headscale container overrides `config.yaml`. Change or remove it there.                         |
| Access rules cannot be edited                    | With `policy.mode: file`, Headscale does not accept rule changes through its API. headscale-ui offers to move the rules to the database.    |
| Enabling HTTPS in Headscale is rolled back       | headscale-ui still connects over HTTP. First set `HEADSCALE_URL` to the `https://` address the certificate is valid for, then enable HTTPS. |
| Applying a change ends with a proxy timeout      | Increase the proxy's response timeout to at least 90 seconds.                                                                               |
| Single sign-on fails because of the redirect URI | Set `APP_URL` to the public address and register `<APP_URL>/api/auth/callback` with the identity provider.                                  |
| A device cannot be updated from the interface    | This requires Headscale 0.30 and the device's consent: `sudo tailscale set --auto-update`.                                                  |

For other problems, check `docker compose logs ui` and `docker compose logs headscale`, then open an [issue](https://github.com/jqnn/headscale-ui/issues). Include the versions of Headscale and headscale-ui, and remove secrets from logs and configuration files. Report vulnerabilities through the [security policy](SECURITY.md) instead.

## Development

```sh
bun install
cp .env.example .env
mkdir -p data
bun run db:migrate
bun run dev           # http://localhost:3000
```

Before opening a pull request, run the same checks as CI:

```sh
bun run format:check  # Prettier
bun run check         # ESLint, TypeScript, and tests
```

headscale-ui is built with Next.js, tRPC, Prisma (SQLite), Tailwind CSS, and shadcn/ui. The Headscale settings are defined in [`src/lib/config/catalog.ts`](src/lib/config/catalog.ts). To support a new option, add an entry there and its texts under `options` in every language.

All texts of the interface are in [`src/i18n/messages`](src/i18n/messages). To add a language, create a file like `en.ts` there and register it in `messages/index.ts` and in [`src/i18n/config.ts`](src/i18n/config.ts). `bun run check` reports missing texts.

### Releases

Pushing a version tag builds the Docker image for both platforms and publishes it to the GitHub Container Registry:

```sh
git tag v0.1.0 && git push origin v0.1.0
```

The image is published as `ghcr.io/jqnn/headscale-ui` with these tags:

| Image tag      | Content                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------ |
| `0.1.0`        | The release with that version                                                                          |
| `latest`       | The latest stable release                                                                              |
| `0.2.0-beta.1` | A pre-release, which does not change `latest`                                                          |
| `nightly`      | The current state of `main`, rebuilt every 4 hours if it has changed. Not intended for production use. |

## License

Copyright 2026 Jan Scherping. Licensed under the [Apache License 2.0](LICENSE).

headscale-ui is an independent project and is not affiliated with Headscale or Tailscale Inc.
