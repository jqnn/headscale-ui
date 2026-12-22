import { titled } from "~/i18n/server";
import { PeoplePage } from "~/components/people/people-page";

export const generateMetadata = titled("nav.people");

export default function Page() {
  return <PeoplePage />;
}
