"use client";

import { useState } from "react";
import { toast } from "sonner";

import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { useParam } from "~/hooks/use-param";
import { rejectedBy30 } from "~/lib/policy/upgrade";
import { api } from "~/trpc/react";
import { Confirm } from "../app/confirm";
import { Notice, Page, PageHeader } from "../app/page";
import { useDraft } from "../config/draft";
import { Groups } from "./groups";
import { AccessMap } from "./map";
import { Rules } from "./rules";
import { Ssh } from "./ssh";
import { PolicyText } from "./text";
import { usePolicy } from "./use-policy";

export function AccessPage() {
  const { isAdmin, generation } = useDraft();
  const { query, policy, error, writable } = usePolicy();
  const outdated = generation === "0.29" ? rejectedBy30(policy) : [];
  const [view, setView] = useParam("ansicht");
  const tab = view ?? "regeln";
  const editable = isAdmin && writable;
  // Mit kaputtem Text gibt es keine Regeln zu zeigen, nur den Text.
  const broken = error !== undefined;

  return (
    <Page wide={tab === "karte"}>
      <PageHeader
        title="Zugriff"
        description="Wer in deinem Netz was erreichen darf."
      />
      {query.error && <Notice tone="error">{query.error.message}</Notice>}
      {query.isPending && (
        <div className="space-y-4" aria-label="Lade Regeln">
          <Skeleton className="h-10 w-96 max-w-full" />
          <Skeleton className="h-40" />
        </div>
      )}
      {query.data && (
        <>
          {!writable && (
            <FileNotice canSwitch={isAdmin && query.data.canSwitch} />
          )}
          {outdated.length > 0 && (
            <div className="mb-6">
              <Notice tone="warning">
                <p className="font-semibold">
                  Ändere das vor dem Update auf Headscale 0.30
                </p>
                <p className="text-sm">
                  Mit diesen Regeln startet 0.30 nicht, und dann lassen sie sich
                  hier auch nicht mehr ändern.
                </p>
                <ul className="mt-2 list-disc pl-5 text-sm">
                  {outdated.map((text) => (
                    <li key={text}>{text}</li>
                  ))}
                </ul>
              </Notice>
            </div>
          )}
          <Tabs value={broken ? "text" : tab} onValueChange={setView}>
            <div className="-mx-4 mb-5 overflow-x-auto px-4">
              <TabsList>
                <TabsTrigger value="regeln" disabled={broken}>
                  Regeln
                </TabsTrigger>
                <TabsTrigger value="karte" disabled={broken}>
                  Karte
                </TabsTrigger>
                <TabsTrigger value="gruppen" disabled={broken}>
                  Gruppen und Tags
                </TabsTrigger>
                <TabsTrigger value="ssh" disabled={broken}>
                  SSH
                </TabsTrigger>
                <TabsTrigger value="text">Text</TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="regeln">
              <Rules editable={editable} onText={() => setView("text")} />
            </TabsContent>
            <TabsContent value="karte">
              <AccessMap />
            </TabsContent>
            <TabsContent value="gruppen">
              <Groups editable={editable} />
            </TabsContent>
            <TabsContent value="ssh">
              <Ssh editable={editable} />
            </TabsContent>
            <TabsContent value="text">
              <PolicyText editable={editable} />
            </TabsContent>
          </Tabs>
        </>
      )}
    </Page>
  );
}

function FileNotice({ canSwitch }: { canSwitch: boolean }) {
  const [asking, setAsking] = useState(false);
  const utils = api.useUtils();
  const move = api.policy.moveToDatabase.useMutation();
  return (
    <div className="mb-6">
      <Notice
        action={
          canSwitch && (
            <Button variant="outline" onClick={() => setAsking(true)}>
              Bearbeiten einschalten
            </Button>
          )
        }
      >
        <p className="font-semibold">
          Regeln lassen sich noch nicht bearbeiten
        </p>
        <p className="text-sm">
          {canSwitch
            ? "Headscale liest sie aus einer Datei. Damit du sie hier ändern kannst, müssen sie in die Datenbank."
            : "Headscale liest sie aus einer Datei. Stell in der config.yaml policy.mode auf database, um sie hier zu ändern."}
        </p>
      </Notice>
      <Confirm
        open={asking}
        onOpenChange={setAsking}
        title="Regeln in die Datenbank übernehmen?"
        confirm="Übernehmen"
        onConfirm={async () => {
          const result = await move.mutateAsync();
          await utils.invalidate();
          if (result.outcome === "applied")
            toast.success("Du kannst die Regeln jetzt hier bearbeiten.");
          else
            toast.error("Die Umstellung hat nicht geklappt.", {
              description:
                "reason" in result
                  ? result.reason
                  : result.outcome === "invalid"
                    ? result.problems[0]?.message
                    : "Starte Headscale neu und trage die Regeln danach im Reiter Text ein.",
            });
        }}
      >
        Headscale startet dafür neu, und deine Regeln ziehen mit um. In den
        wenigen Sekunden bis dahin dürfen sich alle Geräte gegenseitig
        erreichen. Die alte Datei bleibt liegen, gilt aber nicht mehr.
      </Confirm>
    </div>
  );
}
