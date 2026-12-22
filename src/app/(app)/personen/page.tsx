import type { Metadata } from "next";

import { PeoplePage } from "~/components/people/people-page";

export const metadata: Metadata = { title: "Personen" };

export default function Page() {
  return <PeoplePage />;
}
