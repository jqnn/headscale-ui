# Migrating from another web interface

This guide covers the first four entries in the [list of web interfaces](https://headscale.net/stable/ref/integration/web-ui/) in the Headscale documentation:

- [headscale-ui by gurucomputing](#headscale-ui-by-gurucomputing)
- [HeadscaleUi by simcu](#headscaleui-by-simcu)
- [Headplane](#headplane)
- [headscale-admin](#headscale-admin)

Devices, users, keys, access rules, and DNS settings belong to Headscale, not to the web interface. They stay where they are, and your devices stay connected. You only replace the interface.

Follow the [steps for every migration](#steps-for-every-migration) and read the section on your current interface before you start. You can run both interfaces side by side until you are satisfied, but make changes in only one of them at a time.

> [!NOTE]
> Two of these projects are also called headscale-ui. In this guide, "headscale-ui" without an author always means this project.

## Steps for every migration

### 1. Check the Headscale version

headscale-ui needs Headscale 0.27 or later. Check yours with `headscale version`, or `docker exec headscale headscale version` in Docker.

If it is older, upgrade Headscale first. Go through every minor version in turn, for example 0.25 → 0.26 → 0.27, because Headscale refuses to skip one. Follow the [Headscale upgrade guide](https://headscale.net/stable/setup/upgrade/) and the release notes of each version. Your current interface may stop working along the way. The `headscale` command line always works.

You can stop at 0.27. For the steps to 0.29 and 0.30, headscale-ui [converts `config.yaml` for you](../README.md#upgrading-headscale).

### 2. Back up Headscale

Back up `config.yaml`, the database, and the keys in the Headscale data directory.

### 3. Start headscale-ui next to the old interface

If Headscale runs in Docker, add this service to the Compose file that contains Headscale:

```yaml
services:
  ui:
    image: ghcr.io/jqnn/headscale-ui:<version>
    restart: unless-stopped
    ports:
      - "127.0.0.1:3000:3000"
    environment:
      HEADSCALE_URL: http://headscale:8080
      HEADSCALE_CONTROL: docker
      HEADSCALE_CONTAINER: headscale
      APP_URL: https://headscale-ui.example.com
    volumes:
      - ./ui-data:/data
      # The directory that Headscale already uses, at the same path
      - ./headscale/config:/etc/headscale
      - /var/run/docker.sock:/var/run/docker.sock
```

Adjust these points to your setup:

- **Configuration directory.** Mount the directory that contains your existing `config.yaml`, with write access.
- **Container name.** `HEADSCALE_CONTAINER` is the name of the Headscale container as shown by `docker ps`.
- **Network.** If Headscale is attached to a specific Docker network, attach `ui` to it as well.
- **DNS records file.** If `dns.extra_records_path` in `config.yaml` points outside the configuration directory, for example to `/var/lib/headscale/extra-records.json`, mount the directory of that file at the same path too. If you can only mount it at a different path, set `HEADSCALE_DNS_RECORDS_PATH` to that path. headscale-ui can only edit files that end in `.json`.
- **Docker socket.** The [README](../README.md#docker-compose) explains what access to it means and how to run without it.

Then start it and read the setup code:

```sh
docker compose up -d ui
docker compose logs ui
```

If Headscale runs without Docker, install headscale-ui [from source](../README.md#from-source) and set `HEADSCALE_CONTROL=command`.

### 4. Make it reachable

The simplest way is a hostname of its own. Create a DNS record for the new hostname and add it to your reverse proxy, for example in Caddy:

```caddyfile
headscale-ui.example.com {
    reverse_proxy 127.0.0.1:3000
}
```

If the proxy runs in a container, attach it to the same Docker network and use `ui:3000` instead. The [README](../README.md#reverse-proxy) lists the other requirements. Leave the route to Headscale itself unchanged, because your devices use it.

To serve headscale-ui under a path of an existing hostname instead, set `BASE_PATH`, for example to `/ui`, and forward that path unchanged. Do not use `/admin` on the hostname of Headscale 0.30, because Headscale has its own page there.

### 5. Set it up

Open the new address, enter the setup code, and create your account, which becomes the owner. With access to Docker or the `headscale` binary, headscale-ui then creates its own API key. Otherwise, create a new key and enter it. Do not reuse the key of the old interface, so that you can revoke it later.

### 6. Compare

Check that **Devices**, **People**, **Access**, and **Names & DNS** show what you expect.

If **Access** says that rules cannot be edited yet, Headscale reads them from a file. Click **Turn on editing** to move them to the database. Headscale restarts for this, and for a few seconds all devices may reach each other. With `HEADSCALE_CONTROL=none`, the page explains how to do it by hand.

### 7. Remove the old interface

1. Stop and remove its container or its files.
2. Remove its path from the reverse proxy, along with any CORS headers you added to Headscale for it. headscale-ui talks to Headscale from the server and does not need them.
3. In headscale-ui, open **Settings → Keys → API keys** and revoke the key of the old interface. The list shows how each key starts, and the one marked **This UI** belongs to headscale-ui. Check first that no script uses the same key.

Until you do this, you can go back at any time by using the old interface again.

## headscale-ui by gurucomputing

Repository: [gurucomputing/headscale-ui](https://github.com/gurucomputing/headscale-ui). It is a static page that calls the Headscale API from your browser.

**Watch out for**

- **Same container name.** Its documentation also names the container `headscale-ui`. The service in step 3 therefore sets no `container_name`. If you copy [`compose.example.yaml`](../compose.example.yaml) instead, remove that line until the old container is gone.
- **Similar image name.** The old image is `ghcr.io/gurucomputing/headscale-ui`, the new one is `ghcr.io/jqnn/headscale-ui`.

**Where to find things**

| Before                      | In headscale-ui                                              |
| --------------------------- | ------------------------------------------------------------ |
| Users                       | **People**                                                   |
| Preauth keys of a user      | **Settings → Keys → Join keys**                              |
| Devices, tags, and routes   | **Devices**, in the details of a device                      |
| New device                  | **Devices → Add device**                                     |
| API key and URL in Settings | Stored on the server, under **Settings → Access to this UI** |
| Rolling over the API key    | **Settings → Access to this UI → Renew key**                 |
| Moving a device to a user   | Not available, see below                                     |

Headscale 0.28 removed the function to move a device to another user. Remove the device and add it again for the other person.

**Clean up**

- Remove the `/web` route from the reverse proxy.
- The API key is stored in the browser. Revoke it as described in step 7, and clear the site data for the old address in every browser that used it.

## HeadscaleUi by simcu

Repository: [simcu/headscale-ui](https://github.com/simcu/headscale-ui). It is also a static page that calls the Headscale API from your browser.

**Watch out for**

- **Old Headscale version.** The latest release, 0.1.5, was made for Headscale 0.22 and 0.23. Its route management relies on an API that Headscale 0.26 removed. If you still run a version from that time, step 1 is most of the work: upgrade one minor version at a time, create a backup before each one, and expect to manage Headscale from the command line until you reach 0.27.
- **Same container name.** The `docker run` command in its README also names the container `headscale-ui`. The service in step 3 therefore sets no `container_name`.

**Where to find things**

| Before                    | In headscale-ui                                              |
| ------------------------- | ------------------------------------------------------------ |
| Machine                   | **Devices**                                                  |
| Register Machine          | **Devices → Add device**, then **Device is already waiting** |
| Sub Nets and Exit Node    | **Devices**, in the details of a device                      |
| Edit Tags                 | **Devices**, in the details of a device                      |
| Change Owner              | Not available, removed in Headscale 0.28                     |
| User                      | **People**                                                   |
| PreAuthKeys               | **Settings → Keys → Join keys**                              |
| Change Server and API key | Stored on the server, under **Settings → Access to this UI** |

**Clean up**

- Remove the `/manager` route from the reverse proxy. If you followed the Caddy example in its README, remove the `@ui` matcher, its `handle` block, and the files in `/www/headscale-ui`.
- The API key is stored in the browser in plain text, and the README suggests a lifetime of 9999 days. Revoke it as described in step 7, and clear the site data for the old address in every browser that used it.

## Headplane

Repository: [tale/headplane](https://github.com/tale/headplane). Of the four, Headplane is the only one with a server, a configuration file, and accounts of its own. These do not carry over, so plan some time for the accounts.

### What headscale-ui does not have

Check this list before you migrate:

- SSH sessions in the browser. headscale-ui manages the SSH rules, but you connect with your own SSH client.
- An agent. The operating system and Tailscale version of devices are shown from Headscale 0.30, which reports them itself.
- Signing in with a Headscale API key.
- A NixOS module.

### Settings

Headplane's `config.yaml` is not read. Transfer these values:

| Headplane                                                | headscale-ui                                                                         |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `headscale.url`                                          | `HEADSCALE_URL`                                                                      |
| `headscale.config_path`                                  | `HEADSCALE_CONFIG_PATH`                                                              |
| `headscale.api_key`                                      | Not needed, created during setup                                                     |
| `headscale.public_url`                                   | `HEADSCALE_PUBLIC_URL`                                                               |
| `headscale.dns_records_path`                             | `HEADSCALE_DNS_RECORDS_PATH`, only if the path differs from the one Headscale uses   |
| `server.base_url`                                        | `APP_URL`, with the new address                                                      |
| `server.base_path`                                       | `BASE_PATH`, see [step 4](#4-make-it-reachable)                                      |
| `server.tls_cert_path`, `server.tls_key_path`            | `TLS_CERT_FILE`, `TLS_KEY_FILE`                                                      |
| `server.info_secret`                                     | `INFO_SECRET`                                                                        |
| `server.proxy_auth`, `server.jwt_auth`                   | `PROXY_AUTH_…`, `JWT_AUTH_…`, see the [README](../README.md#sign-in-through-a-proxy) |
| `integration.docker.enabled`                             | `HEADSCALE_CONTROL=docker`                                                           |
| `integration.docker.container_name` or `container_label` | `HEADSCALE_CONTAINER` or `HEADSCALE_CONTAINER_LABEL`                                 |
| `integration.docker.socket`                              | `DOCKER_SOCKET`                                                                      |
| `integration.kubernetes.enabled`                         | `HEADSCALE_CONTROL=kubernetes`, see the [README](../README.md#kubernetes)            |
| `integration.proc.enabled`                               | `HEADSCALE_CONTROL=command` and `HEADSCALE_RESTART_COMMAND`                          |
| `oidc`                                                   | **Settings → Access to this UI**, see [Accounts](#accounts-and-single-sign-on)       |

Both interfaces use port 3000. If Headplane publishes it on the host, give headscale-ui a different one while both are running, for example `127.0.0.1:3001:3000`, and use it in the reverse proxy.

### Accounts and single sign-on

Create accounts under **Settings → Access to this UI**, or let headscale-ui create them at the first sign-in through your identity provider. The roles correspond to those in Headplane:

| Role in Headplane | Role in headscale-ui |
| ----------------- | -------------------- |
| Owner             | **Owner**            |
| Admin             | **Admin**            |
| Network Admin     | **Network**          |
| IT Admin          | **IT**               |
| Auditor           | **Auditor**          |
| Viewer            | **Viewer**           |
| Member            | **Member**           |

The [README](../README.md#roles) describes what each role can do. Members get a page where they connect their own devices and create their own keys.

To let people sign in through your identity provider:

1. Give each account the email address that the provider reports for that person, or turn on **Create accounts automatically** in step 3.
2. Add `<APP_URL>/api/auth/callback` as a redirect URI to the client at the provider.
3. On the same page, turn on **Sign-in with identity provider**. Choose **Use the same provider as Headscale**, or enter the issuer, client ID, and client secret from the `oidc` section of Headplane. The role can come from a claim, and scopes, parameters, and endpoints can be set by hand.

Keep a password on the owner account, so that you can sign in while the provider is unavailable.

The sign-in restrictions of Headscale (`allowed_domains`, `allowed_groups`, and `allowed_users`) are under **Settings → Sign-in with identity provider**. They apply to people who add devices, and to accounts that headscale-ui creates automatically with the same provider.

### Where to find things

| Headplane            | In headscale-ui                                                             |
| -------------------- | --------------------------------------------------------------------------- |
| Machines             | **Devices**                                                                 |
| Users                | **People** for the network, **Settings → Access to this UI** for accounts   |
| Access Control       | **Access**, with **Rules**, **Map**, **Groups and tags**, **SSH**, **Text** |
| DNS                  | **Names & DNS**                                                             |
| Auth keys            | **Settings → Keys → Join keys**                                             |
| Sign-in restrictions | **Settings → Sign-in with identity provider**                               |

Grants with `app` remain in effect. Edit them on the **Text** tab.

### Clean up

1. Stop Headplane first. Otherwise, its agent registers again.
2. If you used the agent, remove the device `headplane-agent` under **Devices**. Then remove the rule that mentions `tag:headplane-agent` under **Access**, and finally the tag itself under **Groups and tags**. With a custom `host_name`, the device and the tag have that name instead. headscale-ui does not need an agent. It shows the operating system and the Tailscale version of devices from Headscale 0.30.
3. Remove the `/admin` route and any redirect from `/` to `/admin` from the reverse proxy. Headscale 0.30 has its own page at `/admin`, which the old route would hide.
4. Remove `<base_url>/admin/oidc/callback` from the client at the identity provider.
5. Revoke all of Headplane's API keys: the one in `headscale.api_key` or `oidc.headscale_api_key`, and any that people used to sign in.
6. Delete Headplane's `config.yaml` and its data directory, `/var/lib/headplane` by default. They contain secrets.

The `me.tale.headplane.target` label on the Headscale container has no effect anymore and can be removed.

## headscale-admin

Repository: [GoodiesHQ/headscale-admin](https://github.com/GoodiesHQ/headscale-admin). It is a static page that calls the Headscale API from your browser.

**Watch out for**

- **Unsaved rules.** The ACL builder keeps changes in the browser until you save them. Save them to Headscale before you migrate.
- **Deploy defaults.** Defaults saved on the Deploy page exist only in the browser. Note them down if you still need them.

**Where to find things**

| Before                          | In headscale-ui                                              |
| ------------------------------- | ------------------------------------------------------------ |
| Users                           | **People**                                                   |
| PreAuth keys of a user          | **Settings → Keys → Join keys**                              |
| Nodes and Routes                | **Devices**, in the details of a device                      |
| Deploy                          | **Devices → Add device**                                     |
| ACLs: Groups, Tag Owners, Hosts | **Access → Groups and tags**                                 |
| ACLs: Auto Approvers            | **Access → Groups and tags**, under **Share without asking** |
| ACLs: Policies                  | **Access → Rules**                                           |
| ACLs: SSH                       | **Access → SSH**                                             |
| ACLs: Config                    | **Access → Text**                                            |
| API URL and API key in Settings | Stored on the server, under **Settings → Access to this UI** |

**Add device** covers the hostname, shared networks, exit nodes, SSH, and using networks shared by others. Append other `tailscale up` options from the Deploy page, such as `--shields-up` or `--operator`, to the command yourself.

**Clean up**

- Remove the `/admin` route from the reverse proxy. Headscale 0.30 has its own page at `/admin`, which the old route would hide.
- If you used the Traefik example in its README, also remove the `headscale-cors` middleware from the labels of the Headscale container.
- The API key is stored in the browser. Revoke it as described in step 7, and clear the site data for the old address in every browser that used it.

## If something does not work

The [troubleshooting section](../README.md#troubleshooting) in the README covers the most common problems. If a step in this guide is wrong or missing, open an [issue](https://github.com/jqnn/headscale-ui/issues).
