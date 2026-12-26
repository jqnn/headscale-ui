import { titled } from "~/i18n/server";
import { BackupPage } from "~/components/settings/backup-page";

export const generateMetadata = titled("nav.backup");

export default function Page() {
  return <BackupPage />;
}
