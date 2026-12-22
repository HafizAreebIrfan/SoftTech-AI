import { useMemo, useState } from "react";
import { KeyIcon, SearchIcon } from "../../../assets/icons";
import { useErrorStore } from "../../../infrastructure/store/errorStore";
import { authenticationLabel, type SavedApi } from "../../../domain/company/companySnapshot";
import { savedApiId } from "../../../domain/company/apiManagementEditor";
import type { BulkAuthFormState, BulkAuthModalProps } from "../../../interfaces/common/bulkAuthModal.interface";
import type { BulkAuthChanges, BulkAuthTarget, BulkAuthTypeOption } from "../../../types/bulkAuth.types";
import { WorkspaceDialog } from "../company/WorkspaceDialog";
import { OAuthCallbackGuide } from "../common/OAuthCallbackGuide";
import ui from "../../../styles/workspace.module.css";
import styles from "../../../styles/bulkAuthModal.module.css";

const AUTH_OPTIONS: BulkAuthTypeOption[] = [
  "No Auth",
  "API Key",
  "Bearer Token",
  "Basic Auth",
  "OAuth 2.0",
  "User OAuth",
];

function getSelectableKey(api: SavedApi, index: number): string {
  const id = savedApiId(api);
  if (id) return `id:${id}`;
  if (api.mcpToolName) return `tool:${api.mcpToolName}`;
  return `idx:${index}`;
}

function toBulkAuthTarget(api: SavedApi): BulkAuthTarget | null {
  const id = savedApiId(api);
  if (id) return { apiId: id };
  if (api.mcpToolName) return { mcpToolName: api.mcpToolName };
  return null;
}

export function BulkAuthModal({ apis, saving, error, onClose, onSave }: BulkAuthModalProps) {
  const isServerOffline = useErrorStore((state) => state.isServerOffline);
  const [search, setSearch] = useState("");
  const [localError, setLocalError] = useState("");
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(
    () => new Set(apis.map((api, index) => getSelectableKey(api, index))),
  );
  const [form, setForm] = useState<BulkAuthFormState>({
    auth: "Bearer Token",
    authHeader: "x-api-key",
    basicUsername: "",
    secret: "",
    clientId: "",
    tokenUrl: "",
    authorizationUrl: "",
    scopes: "",
    clearCredentials: false,
  });

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return apis
      .map((api, index) => ({ api, index, key: getSelectableKey(api, index) }))
      .filter(({ api }) =>
        !query ||
        `${api.name || ""} ${api.baseUrl || ""}${api.endpoint || ""} ${api.method || ""} ${api.mcpToolName || ""}`
          .toLowerCase()
          .includes(query),
      );
  }, [apis, search]);

  const toggleItem = (key: string) => {
    setLocalError("");
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectAllVisible = () => {
    setLocalError("");
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      for (const item of filtered) next.add(item.key);
      return next;
    });
  };

  const deselectAllVisible = () => {
    setLocalError("");
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      for (const item of filtered) next.delete(item.key);
      return next;
    });
  };

  const handleSave = () => {
    setLocalError("");
    const targets: BulkAuthTarget[] = [];
    for (let i = 0; i < apis.length; i++) {
      const key = getSelectableKey(apis[i], i);
      if (!selectedKeys.has(key)) continue;
      const target = toBulkAuthTarget(apis[i]);
      if (!target) {
        setLocalError(`API "${apis[i].name || `API ${i + 1}`}" has no saved identifier. Refresh and try again.`);
        return;
      }
      targets.push(target);
    }

    if (targets.length === 0) {
      setLocalError("Select at least one API to update.");
      return;
    }

    const changes: BulkAuthChanges = {
      authType: form.auth,
      requiresAuth: form.auth === "User OAuth",
    };

    const secret = form.secret.trim();

    if (form.auth === "No Auth") {
      changes.clearCredentials = true;
    } else if (form.auth === "API Key") {
      const headerName = form.authHeader.trim();
      if (!headerName) {
        setLocalError("Enter an API key header name.");
        return;
      }
      changes.authHeader = headerName;
      if (secret) changes.apiKey = secret;
      else if (!form.clearCredentials) {
        setLocalError("Enter the API key value, or check remove stored credentials.");
        return;
      }
    } else if (form.auth === "Bearer Token") {
      if (secret) changes.bearerToken = secret;
      else if (!form.clearCredentials) {
        setLocalError("Enter the Bearer token value, or check remove stored credentials.");
        return;
      }
    } else if (form.auth === "Basic Auth") {
      const username = form.basicUsername.trim();
      if (!username || !secret) {
        setLocalError("Enter both the Basic username and password or API token.");
        return;
      }
      try {
        changes.headers = [{ key: "Authorization", value: `Basic ${btoa(`${username}:${secret}`)}`, isDynamic: false }];
      } catch {
        setLocalError("Basic credentials contain unsupported characters.");
        return;
      }
    } else if (form.auth === "OAuth 2.0" || form.auth === "User OAuth") {
      const tokenUrl = form.tokenUrl.trim();
      const clientId = form.clientId.trim();
      const authorizationUrl = form.authorizationUrl.trim();
      if (!tokenUrl || !clientId || (form.auth === "User OAuth" && !authorizationUrl)) {
        setLocalError("Enter the OAuth Token URL, Client ID, and Authorization URL (for User OAuth).");
        return;
      }
      changes.oauth = {
        clientId,
        tokenUrl,
        ...(form.auth === "User OAuth" ? { authorizationUrl } : {}),
        scopes: form.scopes.split(/\s+/).filter(Boolean),
        flow: form.auth === "User OAuth" ? "authorization_code" : "client_credentials",
        ...(secret ? { clientSecret: secret } : {}),
      };
    }

    if (form.clearCredentials && form.auth !== "No Auth") {
      changes.clearCredentials = true;
    }

    void onSave(targets, changes);
  };

  const activeError = localError || error;

  return (
    <WorkspaceDialog
      title="Update authentication"
      description="Select the APIs you want to update and apply the new authentication credentials in one atomic save."
      onClose={() => { if (!saving) onClose(); }}
      footer={
        <>
          <button type="button" className={ui.button} disabled={saving} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className={ui.primary} disabled={saving || isServerOffline || selectedKeys.size === 0} onClick={handleSave}>
            <KeyIcon size={15} />
            {saving ? "Saving…" : `Update ${selectedKeys.size} API${selectedKeys.size === 1 ? "" : "s"}`}
          </button>
        </>
      }
    >
      <div className={styles.layout}>
        <div className={styles.selectionHeader}>
          <label className={styles.searchWrap}>
            <SearchIcon size={15} />
            <input
              type="text"
              className={`${ui.input} ${styles.searchInput}`}
              aria-label="Filter APIs for authentication update"
              placeholder="Search APIs by name, path or method"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
          <div className={styles.selectionActions}>
            <button type="button" className={ui.button} disabled={saving || filtered.length === 0} onClick={selectAllVisible}>
              Select all
            </button>
            <button type="button" className={ui.button} disabled={saving || filtered.length === 0} onClick={deselectAllVisible}>
              Deselect all
            </button>
            <span className={styles.selectionCount}>
              {selectedKeys.size} of {apis.length} selected
            </span>
          </div>
        </div>

        {filtered.length > 0 ? (
          <ul className={styles.apiList}>
            {filtered.map(({ api, key }) => {
              const checked = selectedKeys.has(key);
              return (
                <li key={key}>
                  <label className={`${styles.apiItem} ${checked ? styles.apiItemSelected : ""}`}>
                    <input
                      type="checkbox"
                      className={styles.apiCheckbox}
                      checked={checked}
                      disabled={saving}
                      onChange={() => toggleItem(key)}
                    />
                    <div className={styles.apiBody}>
                      <div className={styles.apiTopLine}>
                        <span className={styles.method} data-method={String(api.method || "GET")}>
                          {String(api.method || "GET")}
                        </span>
                        <span className={styles.apiName}>{api.name || "Unnamed API"}</span>
                      </div>
                      <span className={styles.apiEndpoint}>
                        {String(api.baseUrl || "")}{String(api.endpoint || "")}
                      </span>
                      <span className={styles.apiMeta}>
                        Current auth: {authenticationLabel(api.authType)}
                      </span>
                    </div>
                  </label>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className={styles.emptyList}>No APIs match your search.</div>
        )}

        <div className={styles.authSection}>
          <h3 className={styles.sectionTitle}>New authentication settings</h3>
          <label className={ui.field}>
            <span className={ui.label}>Authentication type</span>
            <select
              className={ui.select}
              value={form.auth}
              disabled={saving}
              onChange={(event) =>
                setForm((prev) => ({
                  ...prev,
                  auth: event.target.value as BulkAuthTypeOption,
                  secret: "",
                  basicUsername: "",
                }))
              }
            >
              {AUTH_OPTIONS.map((option) => (
                <option key={option} value={option}>{option}</option>
              ))}
            </select>
          </label>

          {form.auth === "API Key" && (
            <label className={ui.field}>
              <span className={ui.label}>API key header</span>
              <input
                className={ui.input}
                value={form.authHeader}
                disabled={saving}
                onChange={(event) => setForm((prev) => ({ ...prev, authHeader: event.target.value }))}
              />
            </label>
          )}

          {(form.auth === "OAuth 2.0" || form.auth === "User OAuth") && (
            <>
              {form.auth === "User OAuth" && <OAuthCallbackGuide compact />}
              <label className={ui.field}>
                <span className={ui.label}>Token URL</span>
                <input
                  className={ui.input}
                  value={form.tokenUrl}
                  disabled={saving}
                  placeholder="https://auth.example.com/oauth/token"
                  onChange={(event) => setForm((prev) => ({ ...prev, tokenUrl: event.target.value }))}
                />
              </label>
              {form.auth === "User OAuth" && (
                <label className={ui.field}>
                  <span className={ui.label}>Authorization URL</span>
                  <input
                    className={ui.input}
                    value={form.authorizationUrl}
                    disabled={saving}
                    placeholder="https://auth.example.com/oauth/authorize"
                    onChange={(event) => setForm((prev) => ({ ...prev, authorizationUrl: event.target.value }))}
                  />
                </label>
              )}
              <div className={ui.gridTwo}>
                <label className={ui.field}>
                  <span className={ui.label}>Client ID</span>
                  <input
                    className={ui.input}
                    value={form.clientId}
                    disabled={saving}
                    onChange={(event) => setForm((prev) => ({ ...prev, clientId: event.target.value }))}
                  />
                </label>
                <label className={ui.field}>
                  <span className={ui.label}>Scopes (space separated)</span>
                  <input
                    className={ui.input}
                    value={form.scopes}
                    disabled={saving}
                    onChange={(event) => setForm((prev) => ({ ...prev, scopes: event.target.value }))}
                  />
                </label>
              </div>
            </>
          )}

          {form.auth === "Basic Auth" && (
            <label className={ui.field}>
              <span className={ui.label}>Basic username / email</span>
              <input
                autoComplete="username"
                className={ui.input}
                value={form.basicUsername}
                disabled={saving}
                placeholder="Username or email"
                onChange={(event) => setForm((prev) => ({ ...prev, basicUsername: event.target.value }))}
              />
            </label>
          )}

          {form.auth !== "No Auth" && (
            <label className={ui.field}>
              <span className={ui.label}>
                {form.auth.includes("OAuth")
                  ? "Client secret"
                  : form.auth === "API Key"
                    ? "API key"
                    : form.auth === "Basic Auth"
                      ? "Password / API token"
                      : "Bearer token"}
              </span>
              <input
                type="password"
                autoComplete="new-password"
                className={ui.input}
                value={form.secret}
                disabled={saving}
                placeholder={form.auth.includes("OAuth") ? "Enter client secret (optional if keeping existing)" : "Enter new credential"}
                onChange={(event) => setForm((prev) => ({ ...prev, secret: event.target.value }))}
              />
              <span className={ui.help}>
                Credentials are sent directly to your backend and applied only to the selected APIs.
              </span>
            </label>
          )}

          {form.auth !== "No Auth" && (
            <label className={styles.checkboxRow}>
              <input
                type="checkbox"
                checked={form.clearCredentials}
                disabled={saving}
                onChange={(event) => setForm((prev) => ({ ...prev, clearCredentials: event.target.checked }))}
              />
              <span>Clear previously stored credentials on selected APIs before applying</span>
            </label>
          )}
        </div>

        {activeError && (
          <p className={ui.error} role="alert">
            {activeError}
          </p>
        )}
      </div>
    </WorkspaceDialog>
  );
}
