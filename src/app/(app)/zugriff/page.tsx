import { titled } from "~/i18n/server";
import { AccessPage } from "~/components/policy/access-page";

export const generateMetadata = titled("nav.access");

export default function Page() {
  return <AccessPage />;
}
