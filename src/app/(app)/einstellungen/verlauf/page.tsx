import type { Metadata } from "next";

import { HistoryPage } from "~/components/settings/history-page";

export const metadata: Metadata = { title: "Verlauf" };

export default function Page() {
  return <HistoryPage />;
}
