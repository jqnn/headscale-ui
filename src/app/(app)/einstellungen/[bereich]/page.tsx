import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SectionPage } from "~/components/settings/section-page";
import { SECTIONS } from "~/lib/config/catalog";

type Props = { params: Promise<{ bereich: string }> };

const find = async ({ params }: Props) => {
  const { bereich } = await params;
  return Object.hasOwn(SECTIONS, bereich)
    ? (bereich as keyof typeof SECTIONS)
    : notFound();
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: SECTIONS[await find(props)].title };
}

export default async function Page(props: Props) {
  return <SectionPage section={await find(props)} />;
}
