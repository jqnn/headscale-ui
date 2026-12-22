import type { Metadata } from "next";

import { OidcPage } from "~/components/settings/oidc-page";

export const metadata: Metadata = { title: "Anmeldung über Identity Provider" };

export default function Page() {
  return <OidcPage />;
}
