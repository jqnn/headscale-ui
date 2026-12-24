import { QueryClient } from "@tanstack/react-query";

import { pageData } from "./transformer";

export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 3000,
        // Errors from Headscale are usually unambiguous; one retry is enough, and the
        // browser takes care of it.
        retry: typeof window === "undefined" ? false : 1,
      },
      dehydrate: {
        serializeData: pageData.serialize,
      },
      hydrate: {
        deserializeData: pageData.deserialize,
      },
    },
  });
