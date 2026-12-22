# Security policy

headscale-ui can change the configuration of a Headscale server and, depending on the setup, has access to the Docker socket. Security reports are therefore handled with priority.

## Supported versions

Security fixes are released for the latest version only. Update to the latest release before reporting an issue, if possible.

| Version                    | Supported                   |
| -------------------------- | --------------------------- |
| Latest release             | Yes                         |
| Older releases             | No                          |
| `nightly` and pre-releases | No, but reports are welcome |

## Reporting a vulnerability

**Do not report vulnerabilities in public issues, discussions, or pull requests.**

Use [GitHub's private vulnerability reporting](https://github.com/jqnn/headscale-ui/security/advisories/new) instead. Please include:

- the versions of headscale-ui and Headscale
- how headscale-ui is deployed (Docker or from source, value of `HEADSCALE_CONTROL`, reverse proxy)
- the steps to reproduce the issue, or a proof of concept
- the impact you expect, and which account role an attacker needs

Remove API keys, client secrets, and other credentials from logs and configuration files before sending them.

## What to expect

| Step                             | Target                                         |
| -------------------------------- | ---------------------------------------------- |
| First response                   | Within 7 days                                  |
| Fix for critical vulnerabilities | Within 30 days of confirmation, where possible |

You will be kept informed about the progress. Once a fix is available, a security advisory is published, and you are credited in it unless you prefer to remain anonymous. Please keep the details confidential until then.

## Scope

In scope is the code in this repository and the Docker images published from it. Examples:

- bypassing sign-in, setup, or single sign-on
- accounts doing or reading more than their role allows
- disclosure of API keys, client secrets, or `secret.key`
- executing commands on the host or in the Headscale container beyond the documented functions

Not in scope:

- vulnerabilities in Headscale or Tailscale, which should be reported to those projects
- attacks that require an owner or admin account, access to the host, or access to `DATA_DIR`
- risks described in the [README](README.md#security), such as the privileges that come with the Docker socket
- installations that are exposed to the internet without HTTPS
