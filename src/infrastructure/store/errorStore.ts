import { create } from "zustand";

export interface CriticalErrorPayload {
  status: number;
  title: string;
  message: string;
  onRetry?: () => void;
}

export interface ErrorStore {
  error: CriticalErrorPayload | null;
  isServerOffline: boolean;
  serverOfflineMessage: string;
  showErrorModal: (payload: CriticalErrorPayload) => void;
  clearError: () => void;
  markServerOffline: (message?: string) => void;
  markServerOnline: () => void;
}

const DEFAULT_OFFLINE_MSG =
  "Server is currently unreachable. Actions are paused until the server is back online.";

export const useErrorStore = create<ErrorStore>((set) => ({
  error: null,
  isServerOffline: false,
  serverOfflineMessage: DEFAULT_OFFLINE_MSG,
  showErrorModal: (error) => set({ error }),
  clearError: () => set({ error: null }),
  markServerOffline: (message) =>
    set({
      isServerOffline: true,
      serverOfflineMessage: message || DEFAULT_OFFLINE_MSG,
    }),
  markServerOnline: () =>
    set((state) =>
      state.isServerOffline
        ? { isServerOffline: false, serverOfflineMessage: DEFAULT_OFFLINE_MSG, error: null }
        : state,
    ),
}));
