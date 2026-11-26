import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getCompanyApi } from "../adapters/api/authApi";
import { parseCompanySnapshot } from "../domain/company/companySnapshot";
import { useAuthStore } from "../infrastructure/store/authStore";

export const companySnapshotKey = (companyId: string) => ["company-snapshot", companyId] as const;

export function useCompanySnapshot() {
  const companyId = useAuthStore((state) => state.user?.id || "");
  return useQuery({
    queryKey: companySnapshotKey(companyId),
    enabled: Boolean(companyId),
    queryFn: async () => {
      const response = await getCompanyApi(companyId);
      if (!response.success) throw new Error("Could not load the saved company configuration.");
      return parseCompanySnapshot(response.data, companyId);
    },
    staleTime: 30_000,
    retry: 1,
    refetchOnWindowFocus: false,
  });
}

export function useSaveCompanySnapshot() {
  const queryClient = useQueryClient();
  return (value: unknown, companyId: string) => {
    const snapshot = parseCompanySnapshot(value, companyId);
    queryClient.setQueryData(companySnapshotKey(companyId), snapshot);
    if (useAuthStore.getState().user?.id === companyId) {
      useAuthStore.getState().setAuth(snapshot);
    }
    return snapshot;
  };
}
