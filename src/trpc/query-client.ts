import {
  defaultShouldDehydrateQuery,
  MutationCache,
  QueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import SuperJSON from "superjson";

export const createQueryClient = () =>
  new QueryClient({
    // Jede fehlgeschlagene Aktion meldet sich, auch wenn die Stelle, die sie
    // ausgelöst hat, nichts dazu tut. Formulare zeigen Fehler selbst an und
    // schalten das mit meta.quiet ab.
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        if (!mutation.meta?.quiet)
          toast.error(error.message, { duration: 10_000 });
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 3000,
        // Fehler von Headscale sind meist eindeutig; einmal nachfassen reicht.
        retry: 1,
      },
      dehydrate: {
        serializeData: SuperJSON.serialize,
        shouldDehydrateQuery: (query) =>
          defaultShouldDehydrateQuery(query) ||
          query.state.status === "pending",
      },
      hydrate: {
        deserializeData: SuperJSON.deserialize,
      },
    },
  });
