import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SectionPage } from "~/components/settings/section-page";
import { getI18n } from "~/i18n/server";
import { SECTIONS } from "~/lib/config/catalog";

type Props = { params: Promise<{ bereich: string }> };

const find = async ({ params }: Props) => {
  const { bereich } = await params;
  return SECTIONS.find((section) => section === bereich) ?? notFound();
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t(`sections.${await find(props)}.title`) };
}

export default async function Page(props: Props) {
  return <SectionPage section={await find(props)} />;
}
