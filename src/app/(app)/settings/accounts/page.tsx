import { titled } from "~/i18n/server";
import { AccountsPage } from "~/components/settings/accounts-page";

export const generateMetadata = titled("accounts.title");

export default function Page() {
  return <AccountsPage />;
}
