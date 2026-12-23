import { Frame } from "~/components/app/frame";

// Depends on sign-in and database, so it must never be generated at build time.
export const dynamic = "force-dynamic";

export default Frame;
