import type { I18n } from "~/i18n";

/** What is needed of an error, whether it comes from tRPC or not. */
export type Problem = {
  message: string;
  name?: string;
  data?: { code?: string; errorId?: string } | null;
};

export type Failure = {
  text: string;
  /** Leads to the matching line in the log of this UI. */
  id: string | null;
  /** Trying again is pointless: the session is over. */
  signIn: boolean;
};

/** Says what went wrong in words that help. */
export function explainFailure(error: Problem, { t }: I18n): Failure {
  const failure = { text: error.message, id: null, signIn: false };
  if (error.name !== "TRPCClientError") return failure;
  // Our server always sends details along. Without them there is no connection
  // to it, or a proxy in between has answered.
  if (!error.data) return { ...failure, text: t("failure.offline") };
  if (error.data.code === "UNAUTHORIZED")
    return { ...failure, text: t("failure.session"), signIn: true };
  return { ...failure, id: error.data.errorId ?? null };
}

const shown = new WeakSet<object>();

/** Whoever shows an error in place keeps it from popping up a second time. */
export function markShown(error: unknown) {
  if (typeof error === "object" && error !== null) shown.add(error);
}
export const wasShown = (error: unknown) =>
  typeof error === "object" && error !== null && shown.has(error);
