import { MutationCache, QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import SuperJSON from "superjson";

export const createQueryClient = () =>
  new QueryClient({
    // Every failed action reports itself, even if the place that triggered it
    // does nothing about it. Forms show errors themselves and turn this off
    // with meta.quiet.
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        if (!mutation.meta?.quiet)
          toast.error(error.message, { duration: 10_000 });
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 3000,
        // Errors from Headscale are usually unambiguous; one retry is enough, and the
        // browser takes care of it.
        retry: typeof window === "undefined" ? false : 1,
      },
      dehydrate: {
        serializeData: SuperJSON.serialize,
      },
      hydrate: {
        deserializeData: SuperJSON.deserialize,
      },
    },
  });
