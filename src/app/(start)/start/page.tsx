import { StartPage } from "~/components/start/start-page";
import { titled } from "~/i18n/server";

export const generateMetadata = titled("start.title");

export default function Page() {
  return <StartPage />;
}
