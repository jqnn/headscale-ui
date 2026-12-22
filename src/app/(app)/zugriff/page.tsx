import type { Metadata } from "next";

import { AccessPage } from "~/components/policy/access-page";

export const metadata: Metadata = { title: "Zugriff" };

export default function Page() {
  return <AccessPage />;
}
