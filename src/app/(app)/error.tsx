"use client";

import { PageFailure, type FailureProps } from "~/components/app/page-failure";
import { Page } from "~/components/app/page";

/** Keeps the navigation, and with it pending changes to config.yaml. */
export default function ErrorPage(props: FailureProps) {
  return (
    <Page>
      <PageFailure {...props} />
    </Page>
  );
}
