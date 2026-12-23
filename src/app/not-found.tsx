import { Frame, HomeLink, Message } from "~/components/app/frame";
import { getI18n, titled } from "~/i18n/server";

export const generateMetadata = titled("app.notFound");

export default async function NotFound() {
  const { t } = await getI18n();
  return (
    <Frame>
      <Message
        title={t("app.notFound")}
        actions={<HomeLink>{t("app.toHome")}</HomeLink>}
      >
        <p>{t("app.notFoundText")}</p>
      </Message>
    </Frame>
  );
}
