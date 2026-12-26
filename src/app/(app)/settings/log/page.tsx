import { titled } from "~/i18n/server";
import { LogPage } from "~/components/settings/log-page";

export const generateMetadata = titled("nav.log");

export default function Page() {
  return <LogPage />;
}
