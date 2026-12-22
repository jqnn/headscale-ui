# Contributing

Bug reports, ideas, and pull requests are welcome. For larger changes, open an [issue](https://github.com/jqnn/headscale-ui/issues) first, so that we can agree on the direction before you put work into it.

Report vulnerabilities privately as described in the [security policy](SECURITY.md), not in an issue or pull request.

## Pull requests

1. Set up the project as described under [Development](README.md#development).
2. Keep each pull request to one topic, and add tests for changed behavior.
3. Add texts of the interface to every language in [`src/i18n/messages`](src/i18n/messages). If you do not speak one of them, say so in the pull request.
4. Run `bun run format:check` and `bun run check`. CI runs the same checks, builds the Docker image, and scans it for vulnerabilities.

Write code comments, commit messages, and pull requests in English. Contributions are licensed under the [Apache License 2.0](LICENSE).
