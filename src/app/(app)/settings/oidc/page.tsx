import { titled } from "~/i18n/server";
import { OidcPage } from "~/components/settings/oidc-page";

export const generateMetadata = titled("nav.oidc");

export default function Page() {
  return <OidcPage />;
}
