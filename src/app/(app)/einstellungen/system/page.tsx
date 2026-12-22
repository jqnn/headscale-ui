import { titled } from "~/i18n/server";
import { SystemPage } from "~/components/settings/system-page";

export const generateMetadata = titled("nav.system");

export default function Page() {
  return <SystemPage />;
}
