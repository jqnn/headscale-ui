export const REPO = "https://github.com/jqnn/headscale-ui";

/** Page that says what is in a version. release.yml names the nightly ones. */
export function releaseUrl(version: string) {
  const commit = /^nightly-([0-9a-f]{7})-/.exec(version)?.[1];
  if (commit) return `${REPO}/commits/${commit}`;
  return /^\d+\.\d+\.\d+/.test(version)
    ? `${REPO}/releases/tag/v${version}`
    : `${REPO}/releases`;
}

/**
 * Form for a bug report that already contains the versions. The names of the
 * fields are the ids in .github/ISSUE_TEMPLATE/bug_report.yml.
 */
export function reportUrl(version: string, headscale?: string) {
  const fields = new URLSearchParams({
    template: "bug_report.yml",
    version,
  });
  if (headscale) fields.set("headscale", headscale);
  return `${REPO}/issues/new?${fields.toString()}`;
}
