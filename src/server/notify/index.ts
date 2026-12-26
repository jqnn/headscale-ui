import "server-only";

import { getI18n } from "~/i18n/server";
import { issuesOf } from "~/lib/attention";
import { isOurs } from "~/lib/api-key";
import { newsOf, report, type News } from "~/lib/news";
import { REPO, releaseUrl } from "~/lib/project";
import { isNewer } from "~/lib/version";
import { fixedAppUrl } from "~/server/auth/session";
import { withBlocked } from "~/server/blocked";
import { crashReason } from "~/server/config/service";
import { headscale, HeadscaleError } from "~/server/headscale";
import { log } from "~/server/log";
import {
  getConnection,
  getSetting,
  setSetting,
  type Settings,
} from "~/server/settings";
import { uiVersion } from "~/server/version";
import { deliver, type ChannelName, type Channels, type Message } from "./send";

const MINUTE = 60_000;
/** A restart is over by then, so nobody is alarmed for nothing. */
const DOWN_AFTER = 3 * MINUTE;
const DAY = 24 * 60 * MINUTE;
const MAX_LINES = 10;

type State = Settings["notifications.state"];
type Setup = Settings["notifications"];

/** Tells people what is new since the last time, if they want to know. */
export async function notify(happened: News[]) {
  const setup = await getSetting("notifications");
  if (!setup || !Object.keys(setup.channels).length) return;
  const before: State = (await getSetting("notifications.state")) ?? {
    sent: [],
    waiting: [],
  };
  const after = await tell(setup, await look(setup, before, happened));
  if (JSON.stringify(after) !== JSON.stringify(before))
    await setSetting("notifications.state", after);
}

/** What there is to say right now. */
async function look(
  { kinds }: Setup,
  state: State,
  happened: News[],
): Promise<State> {
  const i18n = await getI18n();
  const { t } = i18n;
  const found: News[] = [...happened];
  const answer = await ask().catch((error: unknown) => ({ error }));
  let { downSince } = state;
  if ("error" in answer) {
    downSince ??= new Date().toISOString();
    if (Date.now() - Date.parse(downSince) >= DOWN_AFTER)
      found.push({
        id: `down/${downSince}`,
        kind: "down",
        text: await whyDown(answer.error),
        link: "/settings/system",
      });
  } else {
    found.push(
      ...issuesOf(answer.nodes, answer.status).map((i) => newsOf(i, i18n)),
    );
    const id = `down/${downSince}`;
    // Nobody needs to hear that it is back who never heard that it was gone.
    if (state.sent.includes(id) && !state.waiting.some((n) => n.id === id))
      found.push({
        id: `up/${downSince}`,
        kind: "down",
        text: t("notify.up"),
        link: "/settings/system",
        once: true,
      });
    downSince = undefined;
  }
  const latest = kinds.includes("version")
    ? await latestVersions(state.latest)
    : undefined;
  const running = "error" in answer ? null : answer.version;
  if (latest?.headscale && running && isNewer(latest.headscale, running))
    found.push({
      id: `version/headscale/${latest.headscale}`,
      kind: "version",
      text: t("notify.version", {
        name: "Headscale",
        version: latest.headscale,
        // 0.27.1 calls itself v0.27.1+dirty.
        current: running.replace(/^v|\+.*$/g, ""),
      }),
      link: `https://github.com/juanfont/headscale/releases/tag/v${latest.headscale}`,
    });
  if (latest?.ui && isNewer(latest.ui, uiVersion()))
    found.push({
      id: `version/ui/${latest.ui}`,
      kind: "version",
      text: t("notify.version", {
        name: "headscale-ui",
        version: latest.ui,
        current: uiVersion(),
      }),
      link: releaseUrl(latest.ui),
    });
  return {
    ...state,
    ...report(
      state,
      found.filter((news) => kinds.includes(news.kind)),
      (id) => "error" in answer && !/^(down|version\/ui)\//.test(id),
    ),
    downSince,
    latest,
  };
}

async function ask() {
  const client = await headscale();
  const [nodes, health, keys, connection] = await Promise.all([
    client.nodes().then(withBlocked),
    client.health(),
    client.apiKeys(),
    getConnection(),
  ]);
  const own = keys.find((key) => isOurs(key.prefix, connection?.apiKey));
  return {
    nodes,
    version: client.version,
    status: { online: true as const, health, keyExpiry: own?.expiry ?? null },
  };
}

async function whyDown(error: unknown) {
  const { t } = await getI18n();
  // It answers, just not with what was asked for.
  if (error instanceof HeadscaleError && error.status !== 0)
    return t("notify.trouble", { reason: error.message });
  const reason = await crashReason().catch(() => null);
  return [t("notify.down"), reason].filter(Boolean).join("\n");
}

async function latestVersions(
  known: State["latest"],
): Promise<State["latest"]> {
  if (known && Date.now() - Date.parse(known.at) < DAY) return known;
  const ask = async (repository: string) => {
    const response = await fetch(
      `https://api.github.com/repos/${repository}/releases/latest`,
      {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "headscale-ui",
        },
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!response.ok) throw new Error(`status ${response.status}`);
    const { tag_name: tag } = (await response.json()) as { tag_name: string };
    return tag.replace(/^v/, "");
  };
  const quietly = (repository: string, before: string | null = null) =>
    ask(repository).catch((error: unknown) => {
      log.warn("notify", "could not look up the latest version", {
        repository,
        error,
      });
      return before;
    });
  const [headscale, ui] = await Promise.all([
    quietly("juanfont/headscale", known?.headscale),
    quietly(REPO.replace("https://github.com/", ""), known?.ui),
  ]);
  return { at: new Date().toISOString(), headscale, ui };
}

/** Sends what is waiting. What gets through nowhere is sent again later. */
async function tell(setup: Setup, state: State): Promise<State> {
  const { waiting, failure, ...rest } = state;
  if (!waiting.length) return { ...rest, waiting, failure };
  if (failure && failure.tries > 0 && Date.parse(failure.retryAt) > Date.now())
    return state;
  const message = await write(setup, waiting);
  const failed = await sendAll(setup.channels, message);
  const now = Date.now();
  const delivered = failed.length < Object.keys(setup.channels).length;
  const tries = delivered ? 0 : (failure?.tries ?? 0) + 1;
  return {
    ...rest,
    waiting: delivered ? [] : waiting,
    lastSent: delivered ? new Date(now).toISOString() : state.lastSent,
    failure: failed.length
      ? {
          at: new Date(now).toISOString(),
          text: failed.join("\n"),
          // A mail server may lock out whoever keeps trying a wrong password.
          retryAt: new Date(
            now + Math.min(60, 2 ** tries) * MINUTE,
          ).toISOString(),
          tries,
        }
      : undefined,
  };
}

async function write({ origin }: Setup, news: News[]): Promise<Message> {
  const { t } = await getI18n();
  const home = fixedAppUrl() ?? origin;
  const [first] = news;
  const link = (news.length === 1 && first?.link) || "/devices";
  const more = news.length - MAX_LINES;
  return {
    title: "Headscale",
    text: [
      ...news.slice(0, MAX_LINES).map((entry) => entry.text),
      ...(more > 0 ? [t("notify.more", { n: more })] : []),
    ].join("\n"),
    url: link.startsWith("/") ? home + link : link,
  };
}

/** Returns the reasons for which it did not arrive somewhere. */
async function sendAll(channels: Channels, message: Message) {
  const results = await Promise.all(
    (Object.keys(channels) as ChannelName[]).map(async (name) => {
      try {
        // The two belong together, which the compiler cannot see here.
        await deliver[name](channels[name] as never, message);
        return null;
      } catch (error) {
        log.warn("notify", "message not delivered", { channel: name, error });
        return (error as Error).message;
      }
    }),
  );
  return results.filter((reason) => reason !== null);
}

export async function sendTest(channels: Channels, origin: string) {
  const { t } = await getI18n();
  return sendAll(channels, {
    title: "Headscale",
    text: t("notify.testText"),
    url: fixedAppUrl() ?? origin,
  });
}
