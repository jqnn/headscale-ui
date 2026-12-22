import { titled } from "~/i18n/server";
import { Devices } from "~/components/nodes/devices";

export const generateMetadata = titled("nav.devices");

export default function Page() {
  return <Devices />;
}
