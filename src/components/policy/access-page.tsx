"use client";

import { History } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import { useI18n } from "~/i18n";
import { Button } from "~/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { useParam } from "~/hooks/use-param";
import { rejectedBy30 } from "~/lib/policy/upgrade";
import { api } from "~/trpc/react";
import { Confirm } from "../app/confirm";
import { Loaded } from "../app/loaded";
import { mayOpen } from "../app/nav";
import { Notice, Page, PageHeader } from "../app/page";
import { Line, RowsSkeleton } from "../app/skeletons";
import { useCan } from "../app/viewer";
import { useDraft } from "../config/draft";
import { RestartProgress } from "../config/restart-progress";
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
  const broken = !!query.data && error !== undefined;

  return (
    <Page wide={tab === "map"}>
      <PageHeader
        title={t("nav.access")}
        description={t("access.description")}
        actions={
          mayOpen("/settings/history", can) && (
            <Button variant="outline" asChild>
              <Link href="/settings/history?view=rules">
                <History />
                {t("nav.history")}
              </Link>
            </Button>
          )
        }
      />
      {query.data && !writable && (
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
        <Loaded
          query={query}
          loading={t("access.loading")}
          failed={t("failure.rules")}
          skeleton={
            <>
              <p className="mb-5 max-w-[60ch]">
                <Line className="w-full" />
                <Line className="w-2/3" />
              </p>
              <RowsSkeleton action={null} className="py-3.5" />
            </>
          }
        >
          {() => (
            <>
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
            </>
          )}
        </Loaded>
      </Tabs>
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
        progress={<RestartProgress />}
        onConfirm={async () => {
          const result = await move.mutateAsync();
          await utils.invalidate();
          if (result.outcome === "applied") toast.success(t("access.moved"));
          else
            throw new Error(
              `${t("access.moveFailed")}\n${
                "reason" in result
                  ? result.reason
                  : result.outcome === "invalid"
                    ? (result.problems[0]?.message ?? "")
                    : t("access.moveManual")
              }`,
            );
        }}
      >
        {t("access.moveText")}
      </Confirm>
    </div>
  );
}
