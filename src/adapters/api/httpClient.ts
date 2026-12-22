import { showToast } from "../../utils/toast";
import { useErrorStore } from "../../infrastructure/store/errorStore";
import { env } from "../../infrastructure/config/env";

const criticalStatuses = [503, 502, 504];

export interface RequestOptions {
  skipRedirect?: boolean;
  silent?: boolean;
  _isRetry?: boolean;
  statusOnly?: boolean;
}

interface PostOptions extends RequestOptions {
  /** A live action must not be sent twice, even after a 401 or a redirect. */
  noReplay?: boolean;
  headers?: Record<string, string>;
  decodeError?: (body: unknown) => Error | undefined;
}

export class HttpStatusError extends Error {
  constructor(public readonly status: number) {
    super(`HTTP request failed (${status}).`);
  }
}

export class ServerOfflineError extends Error {
  constructor(
    message = "Server is currently unreachable. Actions are paused until connection is restored.",
  ) {
    super(message);
    this.name = "ServerOfflineError";
  }
}

let lastOfflineToastAt = 0;
function notifyServerOffline(message: string, silent?: boolean) {
  useErrorStore.getState().markServerOffline(message);
  if (silent) return;
  const now = Date.now();
  if (now - lastOfflineToastAt > 4000) {
    lastOfflineToastAt = now;
    showToast(message, "error");
  }
}

function assertServerOnline(silent?: boolean) {
  const state = useErrorStore.getState();
  if (state.isServerOffline) {
    notifyServerOffline(state.serverOfflineMessage, silent);
    throw new ServerOfflineError(state.serverOfflineMessage);
  }
}

function isNetworkFailure(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  if (error instanceof ServerOfflineError) return false;
  const msg = String((error as { message?: string }).message || "");
  return (
    error instanceof TypeError ||
    /failed to fetch|networkerror|network request failed|load failed/i.test(msg)
  );
}

export async function probeServerHealth(): Promise<boolean> {
  const baseUrl = env.isDev ? env.apiBaseUrlLocal : env.apiBaseUrl;
  try {
    const res = await fetch(`${baseUrl}/health`, {
      method: "GET",
      credentials: "include",
    });
    if (!criticalStatuses.includes(res.status)) {
      useErrorStore.getState().markServerOnline();
      return true;
    }
  } catch {
    // Still unreachable
  }
  return false;
}

const handleHttpError = (
  res: Response,
  _url: string,
  options?: RequestOptions,
) => {
  if (criticalStatuses.includes(res.status)) {
    notifyServerOffline(
      `Server is temporarily unreachable (${res.status}). Actions are paused until connection is restored.`,
      options?.silent,
    );
  }
  if (options?.silent) return;

  if (criticalStatuses.includes(res.status) && !options?.skipRedirect) {
    useErrorStore.getState().showErrorModal({
      status: res.status,
      title: `Service Unavailable (${res.status})`,
      message: `The server is temporarily unreachable or undergoing maintenance.`,
      onRetry: async () => {
        const ok = await probeServerHealth();
        if (ok) {
          useErrorStore.getState().clearError();
        }
      },
    });
  } else if (res.status >= 500) {
    showToast(`Server error (${res.status}). Please try again later.`, "error");
  } else if (res.status === 404 && !options?.skipRedirect) {
    showToast("Requested resource not found.", "error");
  }
};

const syncNewToken = (res: Response) => {
  const newToken = res.headers?.get("x-new-token");
  const newRefreshToken = res.headers?.get("x-new-refresh-token");
  if (typeof window !== "undefined") {
    if (newToken) localStorage.setItem("authToken", newToken);
    if (newRefreshToken) localStorage.setItem("refreshToken", newRefreshToken);
  }
};

let sessionExpiredRedirecting = false;

/**
 * Hard-expire the local session: purge both tokens and the persisted auth
 * store, then send the user to /login (with a `session=expired` marker) so
 * no protected screen — onboarding, dashboard, etc. — can be re-entered
 * until they log in again. The signup draft (softtech-signup-store) is kept
 * so the user's onboarding progress survives the re-login.
 */
const forceSessionExpired = async () => {
  if (typeof window === "undefined") return;
  localStorage.removeItem("authToken");
  localStorage.removeItem("refreshToken");
  try {
    // Dynamic import avoids a circular dependency
    // (authStore -> authApi -> httpClient).
    const { useAuthStore } =
      await import("../../infrastructure/store/authStore");
    useAuthStore.getState().clearAuth();
  } catch (e) {
    console.warn("forceSessionExpired: failed to clear auth store:", e);
  }
  if (sessionExpiredRedirecting || window.location.pathname === "/login") {
    return;
  }
  sessionExpiredRedirecting = true;
  showToast("Your session has expired. Please log in again.", "error");
  window.location.replace("/login?session=expired");
};

const getAuthHeaders = (): Record<string, string> => {
  if (typeof window === "undefined") return {};
  const token = localStorage.getItem("authToken");
  const refreshToken = localStorage.getItem("refreshToken");
  const headers: Record<string, string> = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (refreshToken) headers["x-refresh-token"] = refreshToken;
  return headers;
};

let refreshPromise: Promise<string | null> | null = null;

const performTokenRefresh = async (): Promise<string | null> => {
  if (typeof window === "undefined") return null;
  // Never attempt a silent refresh while on the login screen itself.
  if (window.location.pathname === "/login") return null;

  if (!refreshPromise) {
    refreshPromise = (async () => {
      try {
        const baseUrl = env.isDev ? env.apiBaseUrlLocal : env.apiBaseUrl;
        const refreshToken = localStorage.getItem("refreshToken");
        const refreshRes = await fetch(`${baseUrl}/api/company/refresh-token`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(refreshToken ? { "x-refresh-token": refreshToken } : {}),
          },
          body: JSON.stringify({ refreshToken }),
          credentials: "include",
        });

        if (!refreshRes.ok) {
          // The backend rejected the refresh token itself (invalid / expired
          // / user gone) — both tokens are dead and the session can never be
          // recovered without re-login. Network failures (fetch throws) and
          // rate limiting must NOT log the user out.
          if (refreshRes.status === 401 || refreshRes.status === 404) {
            const sessionErr: any = new Error(
              "Session refresh rejected by server",
            );
            sessionErr.isSessionExpired = true;
            throw sessionErr;
          }
          throw new Error("Refresh failed");
        }

        const data = await refreshRes.json();
        const newAccessToken =
          data.token || refreshRes.headers.get("x-new-token");
        const newRefreshToken =
          data.refreshToken || refreshRes.headers.get("x-new-refresh-token");

        if (newAccessToken) {
          localStorage.setItem("authToken", newAccessToken);
        }
        if (newRefreshToken) {
          localStorage.setItem("refreshToken", newRefreshToken);
        }
        return newAccessToken || null;
      } catch (e: any) {
        console.warn("Silent token refresh failed:", e);
        if (e?.isSessionExpired) {
          await forceSessionExpired();
        }
        return null;
      } finally {
        refreshPromise = null;
      }
    })();
  }
  return refreshPromise;
};

export const get = async (
  url: string,
  options?: RequestOptions,
): Promise<any> => {
  assertServerOnline(options?.silent);
  try {
    const res = await fetch(url, {
      method: "GET",
      headers: {
        ...getAuthHeaders(),
      },
      credentials: "include",
    });
    syncNewToken(res);

    if (
      res.status === 401 &&
      !options?._isRetry &&
      !url.includes("/login") &&
      !url.includes("/refresh-token")
    ) {
      const refreshedToken = await performTokenRefresh();
      if (refreshedToken) {
        return get(url, { ...options, _isRetry: true });
      }
    }

    if (!res.ok) {
      if (options?.statusOnly) throw new HttpStatusError(res.status);
      handleHttpError(res, url, options);
      const errorData = await res.json().catch(() => ({}));
      throw new Error(
        errorData.error ||
          errorData.message ||
          errorData.msg ||
          `HTTP error! status: ${res.status}`,
      );
    }
    useErrorStore.getState().markServerOnline();
    return res.json();
  } catch (error: any) {
    if (isNetworkFailure(error)) {
      notifyServerOffline(
        "Server is unreachable. Actions are paused until connection is restored.",
        options?.silent,
      );
    } else if (!options?.silent) {
      console.error("Centralized API Get Error:", error);
    }
    throw error;
  }
};

export const post = async (
  url: string,
  payload: unknown,
  options?: PostOptions,
): Promise<any> => {
  assertServerOnline(options?.silent);
  try {
    const isFormData =
      typeof FormData !== "undefined" && payload instanceof FormData;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        ...(isFormData ? {} : { "Content-Type": "application/json" }),
        ...options?.headers,
        ...getAuthHeaders(),
      },
      body: isFormData ? payload : JSON.stringify(payload),
      credentials: "include",
      ...(options?.noReplay ? { redirect: "error" } : {}),
    });
    syncNewToken(res);
    if (options?.noReplay && (!res.ok || res.status === 202))
      throw new HttpStatusError(res.status);

    if (
      res.status === 401 &&
      !options?._isRetry &&
      !url.includes("/login") &&
      !url.includes("/refresh-token")
    ) {
      const refreshedToken = await performTokenRefresh();
      if (refreshedToken) {
        return post(url, payload, { ...options, _isRetry: true });
      }
    }

    if (!res.ok) {
      handleHttpError(res, url, options);
      const errorData = await res.json().catch(() => ({}));
      const decoded = options?.decodeError?.(errorData);
      if (decoded) throw decoded;
      throw new Error(
        errorData.error ||
          errorData.message ||
          errorData.msg ||
          `HTTP error! status: ${res.status}`,
      );
    }

    useErrorStore.getState().markServerOnline();
    return res.json();
  } catch (error: any) {
    if (isNetworkFailure(error)) {
      notifyServerOffline(
        "Server is unreachable. Actions are paused until connection is restored.",
        options?.silent,
      );
    } else if (!options?.silent) {
      console.error("Centralized API Post Error:", error);
    }
    throw error;
  }
};

export const put = async (
  url: string,
  payload: unknown,
  options?: RequestOptions,
): Promise<any> => {
  assertServerOnline(options?.silent);
  try {
    const res = await fetch(url, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },
      body: JSON.stringify(payload),
      credentials: "include",
    });
    syncNewToken(res);

    if (
      res.status === 401 &&
      !options?._isRetry &&
      !url.includes("/login") &&
      !url.includes("/refresh-token")
    ) {
      const refreshedToken = await performTokenRefresh();
      if (refreshedToken) {
        return put(url, payload, { ...options, _isRetry: true });
      }
    }

    if (!res.ok) {
      handleHttpError(res, url, options);
      const errorData = await res.json().catch(() => ({}));
      throw new Error(
        errorData.error ||
          errorData.message ||
          errorData.msg ||
          `HTTP error! status: ${res.status}`,
      );
    }

    useErrorStore.getState().markServerOnline();
    return res.json();
  } catch (error: any) {
    if (isNetworkFailure(error)) {
      notifyServerOffline(
        "Server is unreachable. Actions are paused until connection is restored.",
        options?.silent,
      );
    } else if (!options?.silent) {
      console.error("Centralized API Put Error:", error);
    }
    throw error;
  }
};
export interface DownloadResponse {
  blob: Blob;
  filename: string;
}

export const postDownload = async (
  url: string,
  payload: unknown,
  signal?: AbortSignal,
  retried = false,
): Promise<DownloadResponse> => {
  assertServerOnline(false);
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/zip",
      ...getAuthHeaders(),
    },
    body: JSON.stringify(payload),
    credentials: "include",
    signal,
  });
  syncNewToken(res);
  if (res.status === 401 && !retried) {
    const token = await performTokenRefresh();
    if (signal?.aborted)
      throw new DOMException("Download cancelled", "AbortError");
    if (token) return postDownload(url, payload, signal, true);
  }
  if (!res.ok) {
    const error = await res.json().catch(() => ({}));
    throw new Error(
      error.message || error.error || `Download failed (${res.status}).`,
    );
  }
  if (
    !res.headers
      .get("Content-Type")
      ?.toLowerCase()
      .startsWith("application/zip")
  ) {
    throw new Error("The server did not return a plugin ZIP.");
  }
  const disposition = res.headers.get("Content-Disposition") || "";
  const rawName =
    /filename="?([^";]+)"?/i.exec(disposition)?.[1] ||
    "openai-plugin-package.zip";
  const filename = rawName.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 160);
  const blob = await res.blob();
  if (blob.size > 12 * 1024 * 1024)
    throw new Error("The plugin ZIP exceeds the download limit.");
  return { blob, filename };
};
