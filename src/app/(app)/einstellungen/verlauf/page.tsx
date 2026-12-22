import { titled } from "~/i18n/server";
import { HistoryPage } from "~/components/settings/history-page";

export const generateMetadata = titled("nav.history");

export default function Page() {
  return <HistoryPage />;
}
