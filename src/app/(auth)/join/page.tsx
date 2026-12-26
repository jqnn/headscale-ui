import { JoinPage } from "~/components/join/join-page";
import { titled } from "~/i18n/server";

export const generateMetadata = titled("join.page");

/** For everyone with an invitation, see server/invites.ts. */
export default function Page() {
  return <JoinPage />;
}
