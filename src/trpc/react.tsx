"use client";

import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { httpBatchLink, loggerLink } from "@trpc/client";
import { createTRPCReact } from "@trpc/react-query";
import { type inferRouterInputs, type inferRouterOutputs } from "@trpc/server";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { copyText } from "~/components/app/copy-button";
import { useI18n } from "~/i18n";
import { basePath } from "~/lib/base-path";
import { explainFailure, wasShown, type Problem } from "~/lib/failure";
import { type AppRouter } from "~/server/api/root";
import { fetchChanged } from "./fetch";
import { createQueryClient } from "./query-client";
import { transformer } from "./transformer";

let clientQueryClientSingleton: QueryClient | undefined = undefined;
const getQueryClient = () => {
  if (typeof window === "undefined") {
    // Server: always make a new query client
    return createQueryClient();
  }
  // Browser: use singleton pattern to keep the same query client
  clientQueryClientSingleton ??= createQueryClient();

  return clientQueryClientSingleton;
};

export const api = createTRPCReact<AppRouter>();

/**
 * Inference helper for inputs.
 *
 * @example type HelloInput = RouterInputs['example']['hello']
 */
export type RouterInputs = inferRouterInputs<AppRouter>;

/**
 * Inference helper for outputs.
 *
 * @example type HelloOutput = RouterOutputs['example']['hello']
 */
export type RouterOutputs = inferRouterOutputs<AppRouter>;

export function TRPCReactProvider(props: { children: React.ReactNode }) {
  const queryClient = getQueryClient();

  const [trpcClient] = useState(() =>
    api.createClient({
      links: [
        loggerLink({
          enabled: (op) =>
            process.env.NODE_ENV === "development" ||
            (op.direction === "down" && op.result instanceof Error),
        }),
        // No streaming link: it sends the headers immediately, and then no
        // cookie could be set when signing in.
        httpBatchLink({
          transformer,
          fetch: fetchChanged,
          url: `${getBaseUrl()}${basePath}/api/trpc`,
          headers: () => {
            const headers = new Headers();
            headers.set("x-trpc-source", "nextjs-react");
            return headers;
          },
        }),
      ],
    }),
  );

  useErrorToasts(queryClient);

  return (
    <QueryClientProvider client={queryClient}>
      <api.Provider client={trpcClient} queryClient={queryClient}>
        {props.children}
      </api.Provider>
    </QueryClientProvider>
  );
}

/**
 * Every failed action reports itself, even if the place that triggered it does
 * nothing about it. Dialogs show errors themselves and mark them as shown;
 * other forms turn this off with meta.quiet. With meta.undone the message says
 * that a change that was already visible has been taken back.
 */
function useErrorToasts(queryClient: QueryClient) {
  const i18n = useI18n();
  useEffect(
    () =>
      queryClient.getMutationCache().subscribe((event) => {
        if (event.type !== "updated" || event.action.type !== "error") return;
        const { meta } = event.mutation.options;
        const error: unknown = event.action.error;
        if (meta?.quiet) return;
        // Only afterwards is it clear whether someone shows the error in place.
        setTimeout(() => {
          if (wasShown(error)) return;
          const { t } = i18n;
          const { text, id, signIn } = explainFailure(error as Problem, i18n);
          toast.error(meta?.undone ? t("failure.undone") : text, {
            description: meta?.undone ? text : undefined,
            duration: 10_000,
            action: signIn
              ? {
                  label: t("login.title"),
                  // A full page load, so that nothing of the old session stays.
                  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                  onClick: () => window.location.assign(`${basePath}/login`),
                }
              : id
                ? {
                    label: t("failure.copyId"),
                    onClick: () => void copyText(id),
                  }
                : undefined,
          });
        });
      }),
    [queryClient, i18n],
  );
}

function getBaseUrl() {
  if (typeof window !== "undefined") return window.location.origin;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return `http://localhost:${process.env.PORT ?? 3000}`;
}
