import type { Metadata } from "next";

import { SettingsOverview } from "~/components/settings/overview";

export const metadata: Metadata = { title: "Einstellungen" };

export default function Page() {
  return <SettingsOverview />;
}
