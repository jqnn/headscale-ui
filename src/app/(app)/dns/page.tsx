import { titled } from "~/i18n/server";
import { DnsPage } from "~/components/dns/dns-page";

export const generateMetadata = titled("nav.dns");

export default function Page() {
  return <DnsPage />;
}
