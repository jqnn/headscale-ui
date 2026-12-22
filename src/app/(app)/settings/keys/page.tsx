import { titled } from "~/i18n/server";
import { KeysPage } from "~/components/settings/keys-page";

export const generateMetadata = titled("nav.keys");

export default function Page() {
  return <KeysPage />;
}
