"use client";

import { Failure, type FailureProps } from "~/components/app/failure";
import { Frame, HomeLink } from "~/components/app/frame";
import { useI18n } from "~/i18n";

export default function ErrorPage(props: FailureProps) {
  const { t } = useI18n();
  return (
    <Frame>
      <Failure {...props}>
        <HomeLink variant="outline">{t("app.toHome")}</HomeLink>
      </Failure>
    </Frame>
  );
}
