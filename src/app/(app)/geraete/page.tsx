import type { Metadata } from "next";

import { Devices } from "~/components/nodes/devices";

export const metadata: Metadata = { title: "Geräte" };

export default function Page() {
  return <Devices />;
}
