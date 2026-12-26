import { titled } from "~/i18n/server";
import { NotificationsPage } from "~/components/settings/notifications-page";

export const generateMetadata = titled("nav.notifications");

export default function Page() {
  return <NotificationsPage />;
}
