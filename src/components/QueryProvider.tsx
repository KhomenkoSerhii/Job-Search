"use client";

import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      // Polling already retries on its own schedule; a failed request just
      // waits for the next tick instead of hammering the API.
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

// One client per browser session (and per request on the server), created
// lazily so it is never shared between users.
export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(makeQueryClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
