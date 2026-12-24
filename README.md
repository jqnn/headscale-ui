<img src="assets/icon.svg" width="64" height="64" alt="">

# headscale-ui

[![CI](https://github.com/jqnn/headscale-ui/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/jqnn/headscale-ui/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/jqnn/headscale-ui)](https://github.com/jqnn/headscale-ui/releases/latest)
[![License](https://img.shields.io/github/license/jqnn/headscale-ui)](LICENSE)

A self-hosted web interface for [Headscale](https://headscale.net), the open source implementation of the Tailscale control server. Administrators manage devices, users, access rules, DNS, single sign-on, and every other setting in `config.yaml` from the browser. Configuration changes are shown as a diff first, validated, and rolled back automatically if Headscale does not start with them.

![Device list with the details of one device open](docs/screenshots/devices.png)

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
- [Upgrading Headscale](#upgrading-headscale)
- [Troubleshooting](#troubleshooting)
- [Development](#development)
- [License](#license)

## Features

| Area               | Capabilities                                                                                                                                                                                                                                                      |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Devices**        | Add devices with a ready-made command, filter and sort, rename, tag, approve subnet routes and exit nodes, manage expiry, log out, and remove. With Headscale 0.30, also approve new devices and update clients.                                                  |
| **Self-service**   | Members sign in to a page of their own, where they connect devices, create join keys, and rename or remove what belongs to them.                                                                                                                                  |
| **Access control** | Write rules as sentences instead of JSON and preview who can reach what before saving. Includes a network map, groups, tags, protocols, `via` routing, SSH rules with re-authentication, and a text editor with search, formatting, and diff for everything else. |
| **DNS**            | MagicDNS, upstream resolvers, custom records, split DNS, and search domains.                                                                                                                                                                                      |
| **Single sign-on** | Configure OIDC for Headscale with templates for Authentik, Keycloak, Google, Microsoft Entra ID, Authelia, and Pocket ID, and test the provider before applying.                                                                                                  |
| **Server**         | HTTPS, relays (DERP), address ranges, database, and logging, plus the full `config.yaml` as text.                                                                                                                                                                 |
| **Governance**     | Seven roles from owner to member, accounts and roles from your identity provider, an audit log, and a configuration history with diffs and restore.                                                                                                               |

![Network map showing what one device can reach](docs/screenshots/map.png)

### How configuration changes are applied

1. **Review.** The change is shown as a diff of `config.yaml`, with secrets masked. Comments in the file are preserved.
2. **Validate.** headscale-ui checks the values. If it can run the `headscale` binary, Headscale checks the complete file as well.
3. **Apply.** The file is written, Headscale is restarted, and its health endpoint is monitored.
4. **Roll back.** If Headscale does not come back up, the previous file is restored, Headscale is restarted again, and the reason is displayed.

Restart and rollback require `HEADSCALE_CONTROL` to be `docker`, `kubernetes`, or `command`. Migrating the file to a newer Headscale version is the one change that is not rolled back, because that version cannot start with the old file.

Access rules stored in the database take effect through the Headscale API without a restart.

## Compatibility

| Component   | Supported                                                            |
| ----------- | -------------------------------------------------------------------- |
| Headscale   | 0.27 to 0.30. Tested with 0.27.1, 0.28.0, 0.29.9, and 0.30.0-beta.1. |
| Platforms   | Release images for `linux/amd64` and `linux/arm64`                   |
| From source | [Bun](https://bun.sh) and Node.js 20.12 or later                     |

headscale-ui detects the version and shows only what that version supports:

| Feature                                                                                              | Available from |
| ---------------------------------------------------------------------------------------------------- | -------------- |
| `via` in access rules, re-authentication at every SSH connection, default key expiry for all devices | 0.29           |
| Device approval, client updates, operating system and Tailscale version of devices                   | 0.30           |

## Architecture

```mermaid
flowchart LR
    admin[Browser] -->|HTTPS| proxy[Reverse proxy]
    proxy --> ui[headscale-ui]
    ui -->|REST API| hs[Headscale]
    ui -->|reads and writes| config[(config.yaml)]
    hs -->|reads at startup| config
    ui -->|restart, validation, logs| control[Docker, Kubernetes, or commands]
    control --> hs
    ui --> data[(SQLite and secret.key)]
```

headscale-ui is a single service that runs next to Headscale. It keeps its own accounts, sessions, history, and audit log in SQLite, separate from the Headscale database. Run exactly one instance per Headscale server: changes are serialized within the process, so multiple replicas are not supported.

## Installation

You need a working `config.yaml` for Headscale.

### Docker Compose

[`compose.example.yaml`](compose.example.yaml) runs Headscale and headscale-ui together. If Headscale is already running, copy only the `ui` service.

```sh
mkdir headscale-ui && cd headscale-ui
curl -fsSL -o compose.yaml https://raw.githubusercontent.com/jqnn/headscale-ui/main/compose.example.yaml
# Adjust the paths, and place config.yaml in headscale/config
docker compose up -d
docker compose logs ui                 # shows the setup code
```

Open <http://127.0.0.1:3000>, enter the setup code, and create the first account, which becomes the owner. headscale-ui then creates its own Headscale API key.

The example uses the latest stable release. To stay on a fixed version, replace `latest` with it; see [Releases](#releases) for the available tags. To build the image yourself, clone the repository and replace the `image` line with `build: .`.

> [!WARNING]
> Access to the Docker socket is equivalent to root access on the host. To run without it, remove the socket mount and set `HEADSCALE_CONTROL=none`. headscale-ui then saves changes, but you restart Headscale yourself, there is no automatic rollback, and you enter the API key manually during setup.

To limit this access, put a socket proxy such as [docker-socket-proxy](https://github.com/Tecnativa/docker-socket-proxy) in between and set `DOCKER_SOCKET=tcp://socket-proxy:2375`. There are two useful levels:

- `POST=1` and `ALLOW_RESTARTS=1` only allow restarting, stopping, and killing containers. Changes are still rolled back if Headscale does not start. However, you enter the API key yourself, Headscale does not check a file before it restarts, the reason for a failed start is not shown, and `HEADSCALE_CONTAINER_LABEL` does not work.
- `CONTAINERS=1`, `POST=1`, and `EXEC=1` allow everything headscale-ui can do, but also creating containers, which is close to full access.

### Kubernetes

headscale-ui runs as a second container in the Headscale pod. With a shared process namespace, it restarts Headscale by ending its process, and Kubernetes starts it again.

```yaml
spec:
  replicas: 1
  strategy:
    type: Recreate
  template:
    spec:
      shareProcessNamespace: true
      containers:
        - name: headscale
          image: headscale/headscale:<version>
          args: ["serve"]
          volumeMounts:
            - { name: config, mountPath: /etc/headscale }
            - { name: data, mountPath: /var/lib/headscale }
        - name: ui
          image: ghcr.io/jqnn/headscale-ui:<version>
          env:
            - { name: HEADSCALE_URL, value: "http://127.0.0.1:8080" }
            - { name: HEADSCALE_CONTROL, value: kubernetes }
          ports:
            - containerPort: 3000
          volumeMounts:
            - { name: ui-data, mountPath: /data }
            - { name: config, mountPath: /etc/headscale }
            - { name: data, mountPath: /var/lib/headscale }
```

- `config.yaml` must be on a writable volume. A ConfigMap is read-only, so copy it to a volume once, for example with an init container.
- Mount both Headscale volumes at the same paths in both containers. headscale-ui runs the `headscale` binary of the other container to validate changes, and that binary reads the same files.
- Both containers must run as the same user. By default, both run as root.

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
- To serve headscale-ui under a path such as `/admin`, set `BASE_PATH=/admin` and forward the path unchanged.

Without a proxy, headscale-ui can serve HTTPS itself: set `TLS_CERT_FILE` and `TLS_KEY_FILE`. It picks up renewed certificates within 30 seconds.

## Migrating from another web interface

Devices, users, keys, and access rules are stored in Headscale, so nothing has to be exported or imported. The [migration guide](docs/migration.md) covers the switch from [headscale-ui by gurucomputing](docs/migration.md#headscale-ui-by-gurucomputing), [HeadscaleUi by simcu](docs/migration.md#headscaleui-by-simcu), [Headplane](docs/migration.md#headplane), and [headscale-admin](docs/migration.md#headscale-admin).

## Configuration

headscale-ui is configured through environment variables. They take precedence over values saved during setup.

Variables marked with * can also be read from a file, for example a Docker secret: append `_FILE` to the name and set it to the path.

### Application

| Variable                        | Description                                                                                               | Default                           |
| ------------------------------- | --------------------------------------------------------------------------------------------------------- | --------------------------------- |
| `DATABASE_URL`                  | SQLite database of headscale-ui                                                                           | `file:/data/ui.db` in the image   |
| `DATA_DIR`                      | Directory for the key that encrypts stored secrets                                                        | `./data`, or `/data` in the image |
| `APP_URL`                       | Public address of headscale-ui                                                                            | Derived from the request          |
| `BASE_PATH`                     | Path under which headscale-ui is served, for example `/admin`. From source, set it before `bun run build` |                                   |
| `TLS_CERT_FILE`, `TLS_KEY_FILE` | PEM files of a certificate and its key, to serve HTTPS directly                                           |                                   |
| `LOG_FORMAT`                    | `text` or `json`                                                                                          | `text`                            |
| `INFO_SECRET` *                 | Turns on [`/api/info`](#monitoring). At least 16 characters                                               |                                   |

### Headscale connection

| Variable                             | Description                                                                              | Default                          |
| ------------------------------------ | ---------------------------------------------------------------------------------------- | -------------------------------- |
| `HEADSCALE_URL`                      | Address at which headscale-ui reaches Headscale                                          | Detected or entered during setup |
| `HEADSCALE_API_KEY` *                | Fixed API key, which you must rotate yourself                                            | Created during setup             |
| `HEADSCALE_PUBLIC_URL`               | Address that devices connect to, for the commands under **Add device**                   | `server_url` in `config.yaml`    |
| `HEADSCALE_CONFIG_PATH`              | Path to `config.yaml` as seen by headscale-ui                                            | `/etc/headscale/config.yaml`     |
| `HEADSCALE_CONFIG_PATH_IN_HEADSCALE` | Path to the same file as seen by Headscale, if it is different                           | `HEADSCALE_CONFIG_PATH`          |
| `HEADSCALE_DNS_RECORDS_PATH`         | Path to the file in `dns.extra_records_path` as seen by headscale-ui, if it is different |                                  |

### Headscale control

| Variable                    | Description                                                                                   | Default                |
| --------------------------- | --------------------------------------------------------------------------------------------- | ---------------------- |
| `HEADSCALE_CONTROL`         | How Headscale is restarted: `docker`, `kubernetes`, `command`, or `none`                      | `none`                 |
| `HEADSCALE_CONTAINER`       | Container name, for `docker`                                                                  | `headscale`            |
| `HEADSCALE_CONTAINER_LABEL` | Finds the container by a label instead of its name: `name` or `name=value`                    |                        |
| `DOCKER_SOCKET`             | Docker socket or address, for `docker`: a path, `unix://`, `tcp://`, `http://`, or `https://` | `/var/run/docker.sock` |
| `HEADSCALE_RESTART_COMMAND` | Restart command, required for `command`                                                       |                        |
| `HEADSCALE_LOG_COMMAND`     | Command that prints the latest log lines, used to explain startup failures                    |                        |
| `HEADSCALE_BINARY`          | Path to the `headscale` binary, used to validate changes and to create the API key            |                        |

### Sign-in through a proxy

If a proxy in front of headscale-ui already authenticates everyone, headscale-ui can rely on it. Use either a header or a signed token, not both. Accounts are created on the first visit. The owner is still created with the setup code, and signing in with a password remains possible at `/login`.

| Variable                                                                         | Description                                                                                       | Default                |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- | ---------------------- |
| `PROXY_AUTH_HEADER`                                                              | Header with the username, for example `Remote-User`                                               |                        |
| `PROXY_AUTH_TRUSTED`                                                             | Addresses the header is accepted from, separated by commas, for example `172.18.0.0/16`           | `127.0.0.1/32,::1/128` |
| `PROXY_AUTH_EMAIL_HEADER`, `PROXY_AUTH_NAME_HEADER`, `PROXY_AUTH_PICTURE_HEADER` | Headers with the email address, full name, and address of a profile picture                       |                        |
| `PROXY_AUTH_ROLE_HEADER`                                                         | Header with a [role](#roles) or a list of groups that contains one                                |                        |
| `JWT_AUTH_HEADER`                                                                | Header with a signed token, for example `Cf-Access-Jwt-Assertion`                                 |                        |
| `JWT_AUTH_ISSUER`, `JWT_AUTH_AUDIENCE`, `JWT_AUTH_JWKS_URL`                      | Expected issuer and audience, and the address of the public keys. Required with `JWT_AUTH_HEADER` |                        |
| `JWT_AUTH_ROLE_CLAIM`                                                            | Claim with the role, for example `groups` or `app.roles`                                          |                        |
| `AUTH_DEFAULT_ROLE`                                                              | Role for new accounts                                                                             | `member`               |
| `AUTH_LOGOUT_URL`                                                                | Where **Sign out** leads                                                                          | No sign-out button     |

> [!WARNING]
> Anyone who can reach headscale-ui from an address in `PROXY_AUTH_TRUSTED` can sign in as anyone. Keep the list as small as possible, and make sure the proxy removes these headers from incoming requests.

See [`.env.example`](.env.example) for a complete example with systemd commands.

## Security

### Authentication and authorization

- **Separate accounts.** headscale-ui accounts are independent of the users in your Headscale network.
- **Roles.** Every account has one of the [roles](#roles) below. The server checks them for every request, not only the interface.
- **Setup code.** The owner account can only be created with the code from the server log.
- **Single sign-on.** Accounts can sign in through OIDC with PKCE, using the same identity provider as Headscale or a different one. Register `<headscale-ui address>/api/auth/callback` as an additional redirect URI. By default, only people whose account was created beforehand with a matching email address are admitted. Accounts can also be [created automatically](#accounts-from-an-identity-provider).
- **Sign-in throttling.** After 10 failed password attempts, an account is locked for up to 10 minutes.

### Roles

| Role        | Can                                                                                                                             |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Owner**   | Do everything and hand over ownership. There is exactly one owner                                                               |
| **Admin**   | Change everything except the owner                                                                                              |
| **Network** | Manage access rules, DNS, address ranges, relays, tags, and routes. View everything else except accounts, history, and API keys |
| **IT**      | Manage devices, people, accounts, keys, and how devices sign in. View access rules and DNS                                      |
| **Auditor** | View everything, including history, keys, and accounts                                                                          |
| **Viewer**  | View devices, people, rules, and settings                                                                                       |
| **Member**  | See and manage only their own devices and join keys                                                                             |

Nobody can assign a role with more rights than their own. A member's account belongs to a person in the network. headscale-ui links them if both use the same identity provider or email address, or you choose the person under **Settings → Access to this UI**. With device approval turned on, devices that members add wait for approval.

### Accounts from an identity provider

Under **Settings → Access to this UI**, open the settings for **Sign-in with identity provider**:

- **Create accounts automatically** gives everyone who signs in an account with the role you choose. With **Use the same provider as Headscale**, this is limited to the people Headscale admits to the network.
- **Take the role from the provider** reads the role from a claim such as `groups`. It is updated at every sign-in. The provider cannot appoint or demote the owner.
- **Sign out of the provider too** ends the session there as well. Register `<headscale-ui address>/login` as a redirect URI for signing out.
- Scopes, additional parameters, and the provider's endpoints can be set by hand. The client secret can be `file:` followed by a path.

### Data protection

- Passwords are hashed with scrypt. Only SHA-256 hashes of session tokens are stored, and sessions expire after 14 days.
- The Headscale API key, SSO credentials, and saved versions of `config.yaml` are encrypted with AES-256-GCM. The key is stored in `DATA_DIR/secret.key`.
- Secrets in `config.yaml` are masked in the interface and in diffs.
- Profile pictures from Gravatar are off by default, because browsers then send a checksum of email addresses to gravatar.com.

### Reporting a vulnerability

Report vulnerabilities privately as described in the [security policy](SECURITY.md), not in a public issue.

### Deployment recommendations

- Restrict network access to headscale-ui to the people who use it, for example through your VPN. Keep a second way to reach the server in case the VPN is unavailable.
- Protect `DATA_DIR`. Anyone who can read it can decrypt the stored secrets.
- The container runs as root. Together with the Docker socket, treat it as a privileged service on the host.

## Operations

### Health check

`GET /api/health` returns HTTP 200 while headscale-ui is running. The Docker image uses it as its health check. It does not report the state of Headscale.

### Monitoring

With `INFO_SECRET` set, `GET /api/info` with the header `Authorization: Bearer <INFO_SECRET>` returns the versions of headscale-ui and Headscale and whether Headscale is healthy:

```json
{
  "status": "ok",
  "version": "0.3.0",
  "headscale": { "reachable": true, "version": "v0.29.9", "healthy": true },
  "runtime": { "node": "26.4.0", "platform": "linux" }
}
```

With `LOG_FORMAT=json`, every log line is a JSON object with `time`, `level`, `component`, and `message`.

### Backup and restore

Back up `DATA_DIR` as a whole. Without `secret.key`, the stored API key and configuration history can no longer be decrypted. With the example Compose file:

```sh
docker compose stop ui
sudo tar czf headscale-ui-backup.tar.gz ui-data
docker compose start ui
```

To restore, stop the service, put the directory back, and start the service again. This backup does not include Headscale: back up its database, keys, and `config.yaml` separately.

### Updating headscale-ui

Read the [release notes](https://github.com/jqnn/headscale-ui/releases) and create a backup. If `compose.yaml` names a fixed version, change it there. Then run:

```sh
docker compose pull ui
docker compose up -d ui
```

If you build the image yourself, run `git pull` and `docker compose up -d --build` instead. The container applies database migrations when it starts.

### Audit log and history

**Settings → History** shows who changed what, and every change made to `config.yaml` through headscale-ui. Administrators can compare and restore earlier versions there. The page lists the latest 200 audit events and 100 configuration changes. Older entries remain in the database.

## Upgrading Headscale

Headscale refuses to skip a minor version, so upgrade one at a time, for example 0.27 → 0.28 → 0.29 → 0.30. Back up the Headscale database before each step.

### From 0.28 to 0.29

Headscale 0.29 does not start if `config.yaml` still contains `oidc.expiry` or `randomize_client_port`. After you replace the image or binary, headscale-ui offers **View conversion**, moves the key expiry to `node.expiry`, and removes the old entries. Random client ports are now part of the access rules. If you used them, the conversion tells you what to add there.

### From 0.29 to 0.30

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

| Symptom                                                                     | Cause and solution                                                                                                                          |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| A changed setting has no effect                                             | A `HEADSCALE_…` environment variable on the Headscale container overrides `config.yaml`. Change or remove it there.                         |
| Access rules cannot be edited                                               | With `policy.mode: file`, Headscale does not accept rule changes through its API. headscale-ui offers to move the rules to the database.    |
| Enabling HTTPS in Headscale is rolled back                                  | headscale-ui still connects over HTTP. First set `HEADSCALE_URL` to the `https://` address the certificate is valid for, then enable HTTPS. |
| Applying a change ends with a proxy timeout                                 | Increase the proxy's response timeout to at least 90 seconds.                                                                               |
| Single sign-on fails because of the redirect URI                            | Set `APP_URL` to the public address and register `<APP_URL>/api/auth/callback` with the identity provider.                                  |
| The proxy authenticates people, but headscale-ui still asks them to sign in | The log says `ignored proxy header from untrusted address` and names the address. Add it to `PROXY_AUTH_TRUSTED`.                           |
| A member does not see their devices                                         | Their account is not linked to a person. Choose the person under **Settings → Access to this UI**.                                          |
| Headscale is not found in Kubernetes                                        | Set `shareProcessNamespace: true` for the pod, and start Headscale with the binary `headscale` and the argument `serve`.                    |
| A device cannot be updated from the interface                               | This requires Headscale 0.30 and the device's consent: `sudo tailscale set --auto-update`.                                                  |

For other problems, check `docker compose logs ui` and `docker compose logs headscale`, then click **Report a problem** at the bottom of any page. This opens an [issue](https://github.com/jqnn/headscale-ui/issues) with the versions of Headscale and headscale-ui already filled in. Remove secrets from logs and configuration files. Report vulnerabilities through the [security policy](SECURITY.md) instead.

## Development

```sh
bun install
cp .env.example .env
mkdir -p data
bun run db:migrate
bun run dev           # http://localhost:3000
```

Contributions are welcome, see the [contribution guide](CONTRIBUTING.md). Before opening a pull request, run the same checks as CI:

```sh
bun run format:check  # Prettier
bun run check         # ESLint, TypeScript, and tests
```

headscale-ui is built with Next.js, tRPC, Prisma (SQLite), Tailwind CSS, and shadcn/ui. The Headscale settings are defined in [`src/lib/config/catalog.ts`](src/lib/config/catalog.ts). To support a new option, add an entry there and its texts under `options` in every language.

All texts of the interface are in [`src/i18n/messages`](src/i18n/messages). To add a language, create a file like `en.ts` there and register it in `messages/index.ts` and in [`src/i18n/config.ts`](src/i18n/config.ts). `bun run check` reports missing texts.

### Releases

Set `version` in `package.json` and merge it. Pushing a version tag on `main` then builds the Docker image for both platforms and publishes it to the GitHub Container Registry, with an SBOM and signed build provenance:

```sh
git tag v0.3.0 && git push origin v0.3.0
```

The image is published as `ghcr.io/jqnn/headscale-ui` with these tags:

| Image tag                       | Content                                                                                                |
| ------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `0.3.0`                         | The release with that version                                                                          |
| `latest`                        | The latest stable release                                                                              |
| `0.4.0-beta.1`                  | A pre-release, which does not change `latest`                                                          |
| `nightly`                       | The current state of `main`, rebuilt every 4 hours if it has changed. Not intended for production use. |
| `nightly-1a2b3c4-20261224-1600` | One particular nightly build, with its commit and time (Europe/Berlin)                                 |

## License

Copyright 2026 Jan Scherping. Licensed under the [Apache License 2.0](LICENSE).

headscale-ui is an independent project and is not affiliated with Headscale or Tailscale Inc.
