import type { Metadata } from "next";

import { AccountsPage } from "~/components/settings/accounts-page";

export const metadata: Metadata = { title: "Zugang" };

export default function Page() {
  return <AccountsPage />;
}
