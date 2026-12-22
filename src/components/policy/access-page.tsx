"use client";

import { useState } from "react";
import { toast } from "sonner";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { Skeleton } from "~/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { useParam } from "~/hooks/use-param";
import { rejectedBy30 } from "~/lib/policy/upgrade";
import { api } from "~/trpc/react";
import { Confirm } from "../app/confirm";
import { Notice, Page, PageHeader } from "../app/page";
import { useCan } from "../app/viewer";
import { useDraft } from "../config/draft";
import { Groups } from "./groups";
import { AccessMap } from "./map";
import { Rules } from "./rules";
import { Ssh } from "./ssh";
import { PolicyText } from "./text";
import { usePolicy } from "./use-policy";

export function AccessPage() {
  const i18n = useI18n();
  const { t } = i18n;
  const { generation } = useDraft();
  const can = useCan();
  const { query, policy, error, writable, editable } = usePolicy();
  const outdated = generation !== "0.30" ? rejectedBy30(policy, i18n) : [];
  const [view, setView] = useParam("view");
  const tab = view ?? "rules";
  // With broken text there are no rules to show, only the text.
  const broken = error !== undefined;

  return (
    <Page wide={tab === "map"}>
      <PageHeader
        title={t("nav.access")}
        description={t("access.description")}
      />
      {query.error && <Notice tone="error">{query.error.message}</Notice>}
      {query.isPending && (
        <div className="space-y-4" aria-label={t("access.loading")}>
          <Skeleton className="h-10 w-96 max-w-full" />
          <Skeleton className="h-40" />
        </div>
      )}
      {query.data && (
        <>
          {!writable && (
            <FileNotice canSwitch={can("admin") && query.data.canSwitch} />
          )}
          {outdated.length > 0 && (
            <div className="mb-6">
              <Notice tone="warning">
                <p className="font-semibold">{t("access.fixFirst")}</p>
                <p className="text-sm">{t("access.fixFirstText")}</p>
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
                <TabsTrigger value="rules" disabled={broken}>
                  {t("access.rules")}
                </TabsTrigger>
                <TabsTrigger value="map" disabled={broken}>
                  {t("access.map")}
                </TabsTrigger>
                <TabsTrigger value="groups" disabled={broken}>
                  {t("access.groups")}
                </TabsTrigger>
                <TabsTrigger value="ssh" disabled={broken}>
                  {t("access.ssh")}
                </TabsTrigger>
                <TabsTrigger value="text">{t("access.text")}</TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="rules">
              <Rules editable={editable} onText={() => setView("text")} />
            </TabsContent>
            <TabsContent value="map">
              <AccessMap />
            </TabsContent>
            <TabsContent value="groups">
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
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  const utils = api.useUtils();
  const move = api.policy.moveToDatabase.useMutation();
  return (
    <div className="mb-6">
      <Notice
        action={
          canSwitch && (
            <Button variant="outline" onClick={() => setAsking(true)}>
              {t("access.enable")}
            </Button>
          )
        }
      >
        <p className="font-semibold">{t("access.readonly")}</p>
        <p className="text-sm">
          {canSwitch ? t("access.readonlyMove") : t("access.readonlyManual")}
        </p>
      </Notice>
      <Confirm
        open={asking}
        onOpenChange={setAsking}
        title={t("access.moveAsk")}
        confirm={t("common.apply")}
        onConfirm={async () => {
          const result = await move.mutateAsync();
          await utils.invalidate();
          if (result.outcome === "applied") toast.success(t("access.moved"));
          else
            toast.error(t("access.moveFailed"), {
              description:
                "reason" in result
                  ? result.reason
                  : result.outcome === "invalid"
                    ? result.problems[0]?.message
                    : t("access.moveManual"),
            });
        }}
      >
        {t("access.moveText")}
      </Confirm>
    </div>
  );
}
