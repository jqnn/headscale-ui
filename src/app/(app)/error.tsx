"use client";

import { Failure, type FailureProps } from "~/components/app/failure";
import { Page } from "~/components/app/page";

/** Keeps the navigation, and with it pending changes to config.yaml. */
export default function ErrorPage(props: FailureProps) {
  return (
    <Page>
      <Failure {...props} />
    </Page>
  );
}
