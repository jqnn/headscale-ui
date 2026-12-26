import "server-only";

import { createTransport } from "nodemailer";

import { getI18n } from "~/i18n/server";
import { HIDDEN } from "~/lib/config/document";
import { Explained } from "~/server/explained";

/** Where messages go. All of them are optional, and all that are set count. */
export type Channels = {
  /** The app for phones, through ntfy.sh or a server of one's own. */
  ntfy?: { server: string; topic: string; token?: string };
  email?: {
    host: string;
    port: number;
    user?: string;
    password?: string;
    from: string;
    to: string[];
  };
  webhook?: { url: string };
};
export type ChannelName = keyof Channels;

/** Whatever the browser does not need to know stays here. */
export function masked({ ntfy, email, webhook }: Channels): Channels {
  return {
    ntfy: ntfy && { ...ntfy, token: ntfy.token && HIDDEN },
    email: email && { ...email, password: email.password && HIDDEN },
    webhook,
  };
}

/**
 * Puts back the secrets that the browser only knows as dots, but only for the
 * server they were entered for. Otherwise any admin could have them sent to one
 * of their own.
 */
export function unmasked(next: Channels, { ntfy, email }: Channels): Channels {
  if (next.ntfy?.token === HIDDEN)
    next.ntfy.token =
      next.ntfy.server === ntfy?.server ? ntfy.token : undefined;
  if (next.email?.password === HIDDEN)
    next.email.password =
      next.email.host === email?.host ? email.password : undefined;
  return next;
}

export type Message = { title: string; text: string; url: string };

const TIMEOUT = 15_000;

/** `fetch` hides what really went wrong one level further down. */
const reasonOf = (error: unknown) => {
  const { message, cause } = error as Error;
  const text = (cause instanceof Error && cause.message) || message;
  // Node adds advice for whoever starts it, which nobody here is.
  return text.replace(/; if the root CA .*/, "");
};

async function post(url: string, body: unknown, token?: string) {
  const { t } = await getI18n();
  const { host } = new URL(url);
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT),
  }).catch((cause: unknown) => {
    throw new Explained(
      t("notify.noConnection", { host, reason: reasonOf(cause) }),
      { cause },
    );
  });
  if (response.ok) return;
  const answer = (await response.text().catch(() => "")).trim();
  throw new Explained(
    t("notify.refused", {
      host,
      reason: answer.slice(0, 200) || String(response.status),
    }),
  );
}

async function mail(
  { host, port, user, password, from, to }: NonNullable<Channels["email"]>,
  { title, text, url }: Message,
) {
  const { t } = await getI18n();
  const transport = createTransport({
    host,
    port,
    secure: port === 465,
    // A password must never travel in the clear.
    requireTLS: !!user,
    auth: user ? { user, pass: password } : undefined,
    connectionTimeout: TIMEOUT,
    greetingTimeout: TIMEOUT,
    socketTimeout: TIMEOUT,
  });
  try {
    await transport.sendMail({
      from,
      to,
      // The first line says more than the name of the program does.
      subject: `${title}: ${text.replace(/\n[^]*/, " …")}`,
      text: `${text}\n\n${url}\n`,
    });
  } catch (cause) {
    const { code, response } = cause as Error & {
      code?: string;
      response?: string;
    };
    const reason = response ?? reasonOf(cause);
    throw new Explained(
      code === "EAUTH"
        ? t("notify.mailLogin", { host })
        : code === "ETLS"
          ? t("notify.mailTls", { host })
          : response || code === "EENVELOPE"
            ? t("notify.refused", { host, reason })
            : t("notify.noConnection", { host: `${host}:${port}`, reason }),
      { cause },
    );
  } finally {
    transport.close();
  }
}

/** Throws with a reason that people understand. */
export const deliver: {
  [Name in ChannelName]: (
    channel: NonNullable<Channels[Name]>,
    message: Message,
  ) => Promise<void>;
} = {
  ntfy: ({ server, topic, token }, { title, text, url }) =>
    post(server, { topic, title, message: text, click: url }, token),
  email: mail,
  webhook: ({ url }, { title, text, url: link }) => {
    const all = `${title}\n${text}\n${link}`;
    // Gotify looks for `title` and `message`, Slack for `text`, Discord for
    // `content`. Everyone else can take what they like.
    return post(url, {
      title,
      message: text,
      url: link,
      text: all,
      content: all,
    });
  },
};
