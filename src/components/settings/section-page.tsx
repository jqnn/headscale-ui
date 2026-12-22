"use client";

import { SECTIONS, type SectionId } from "~/lib/config/catalog";
import { Page, PageHeader } from "../app/page";
import { useDraft } from "../config/draft";
import { ConfigGate } from "../config/gate";
import { OptionGroups } from "../config/option-field";

export const BACK = { href: "/einstellungen", label: "Einstellungen" };

const RELAY_DETAILS = [
  "region_name",
  "region_code",
  "region_id",
  "stun_listen_addr",
  "ipv4",
  "ipv6",
  "verify_clients",
  "private_key_path",
  "add_region_to_map",
].map((key) => `derp.server.${key}`);

/** Seite für einen Bereich der config.yaml, der keine eigene Führung braucht. */
export function SectionPage({
  section,
}: {
  section: Exclude<SectionId, "dns" | "anmeldung">;
}) {
  const draft = useDraft();
  const { title, description } = SECTIONS[section];
  const hide =
    section === "relays" && draft.get<boolean>("derp.server.enabled") === false
      ? RELAY_DETAILS
      : [];
  return (
    <Page>
      <PageHeader title={title} description={description} back={BACK} />
      <ConfigGate>
        <OptionGroups section={section} hide={hide} />
      </ConfigGate>
    </Page>
  );
}
