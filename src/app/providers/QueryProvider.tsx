import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import { useErrorStore } from "../../infrastructure/store/errorStore";

interface QueryProviderProps {
  children: React.ReactNode;
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 1000 * 60 * 5,
      retry: (failureCount) =>
        !useErrorStore.getState().isServerOffline && failureCount < 2,
    },
  },
});

const QueryProvider: React.FC<QueryProviderProps> = ({ children }) => {
  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
};

export default QueryProvider;
