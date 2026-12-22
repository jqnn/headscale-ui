import { titled } from "~/i18n/server";
import { SettingsOverview } from "~/components/settings/overview";

export const generateMetadata = titled("nav.settings");

export default function Page() {
  return <SettingsOverview />;
}
