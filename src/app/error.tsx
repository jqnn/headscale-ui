"use client";

import { PageFailure, type FailureProps } from "~/components/app/page-failure";
import { Frame, HomeLink } from "~/components/app/frame";
import { useI18n } from "~/i18n";

export default function ErrorPage(props: FailureProps) {
  const { t } = useI18n();
  return (
    <Frame>
      <PageFailure {...props}>
        <HomeLink variant="outline">{t("app.toHome")}</HomeLink>
      </PageFailure>
    </Frame>
  );
}
