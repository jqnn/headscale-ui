import type { Metadata } from "next";

import { FilePage } from "~/components/settings/file-page";

export const metadata: Metadata = { title: "config.yaml" };

export default function Page() {
  return <FilePage />;
}
