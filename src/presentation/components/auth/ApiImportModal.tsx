import viewStyles from "../../../styles/ApiImportModal.presentation.module.css";
import React, { FC, useState, useId, useEffect, useRef } from "react";
import axios from "axios";
import { useThemeStore } from "../../../hooks";
import {
  parseOpenApiDocument,
  parsePostmanCollection,
  ExtendedApiConnection,
} from "../../../utils/importers";
import {
  UploadIcon,
  XMarkIcon,
  CheckIcon,
  ServerIcon,
  DatabaseIcon,
  CodeIcon,
  SlidersIcon,
  SpinnerIcon,
  SparklesIcon,
  BoltIcon,
} from "../../../assets/icons";
import { showToast } from "../../../utils/toast";
import styles from "../../../styles/apiImportModal.module.css";

interface ApiImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (apis: ExtendedApiConnection[], mode: "append" | "replace") => void | Promise<void>;
  hasExistingManualApis?: boolean;
  allowReplace?: boolean;
  closeOnImport?: boolean;
}

export const ApiImportModal: FC<ApiImportModalProps> = ({
  isOpen,
  onClose,
  onImport,
  hasExistingManualApis = false,
  allowReplace = true,
  closeOnImport = true,
}) => {
  const { colors, isDark } = useThemeStore();
  const fileInputId = useId();
  const modalTitleId = useId();
  const modalRef = useRef<HTMLDivElement>(null);
  const [importError, setImportError] = useState("");
  const [importing, setImporting] = useState(false);
  const importGuard = useRef(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    modalRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { event.preventDefault(); if (!importGuard.current) closeRef.current(); }
      if (event.key !== "Tab") return;
      const nodes = Array.from(modalRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [tabindex="0"]') || []).filter((node) => node.getClientRects().length > 0);
      if (!nodes.length) { event.preventDefault(); return; }
      const first = nodes[0]; const last = nodes[nodes.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === modalRef.current)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && (document.activeElement === last || document.activeElement === modalRef.current)) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => { document.removeEventListener("keydown", onKeyDown); previousFocus?.focus(); };
  }, [isOpen]);

  // Primary Tab: openapi vs postman
  const [activeTab, setActiveTab] = useState<"openapi" | "postman">("openapi");

  // OpenAPI Sub-mode: url vs file vs paste
  const [openApiMode, setOpenApiMode] = useState<"url" | "file" | "paste">(
    "url",
  );
  // Postman Sub-mode: file vs paste
  const [postmanMode, setPostmanMode] = useState<"file" | "paste">("file");

  // Inputs
  const [urlInput, setUrlInput] = useState("");
  const [rawTextInput, setRawTextInput] = useState("");
  const [isLoadingUrl, setIsLoadingUrl] = useState(false);

  // Filters
  const [audienceScope, setAudienceScope] = useState<
    "all" | "customer" | "admin"
  >("all");
  const [excludeInternalAuth, setExcludeInternalAuth] = useState(true);

  // Parsed State
  const [parsedApis, setParsedApis] = useState<ExtendedApiConnection[]>([]);
  const [docMeta, setDocMeta] = useState<{
    title?: string;
    version?: string;
    baseUrl?: string;
    collectionName?: string;
  } | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");
  const [importMode, setImportMode] = useState<"append" | "replace">(
    allowReplace && !hasExistingManualApis ? "replace" : "append",
  );

  if (!isOpen) return null;

  const applyInitialSelection = (
    apis: ExtendedApiConnection[],
    scope = audienceScope,
    excludeAuth = excludeInternalAuth,
  ) => {
    const valid = apis.filter((a) => {
      if (excludeAuth && a.isInternalAuthRoute) return false;
      if (scope === "customer" && a.audience === "admin") return false;
      if (scope === "admin" && a.audience !== "admin") return false;
      return true;
    });
    setSelectedIds(new Set(valid.map((a) => a.id)));
  };

  // Handle URL fetch & parse (with smart endpoint probing)
  const handleFetchUrl = async () => {
    if (!urlInput.trim()) {
      showToast(
        "Please enter a valid OpenAPI / Swagger URL or backend base URL.",
        "warning",
      );
      return;
    }

    setImportError("");
    setParsedApis([]);
    setSelectedIds(new Set());
    setIsLoadingUrl(true);
    try {
      let raw = urlInput.trim();
      if (!raw.startsWith("http://") && !raw.startsWith("https://")) {
        raw = `https://${raw}`;
      }
      if (raw.endsWith("/")) {
        raw = raw.slice(0, -1);
      }

      const candidateUrls = [
        raw,
        `${raw}/openapi.json`,
        `${raw}/swagger.json`,
        `${raw}/api-docs/json`,
        `${raw}/api-docs.json`,
        `${raw}/docs/swagger.json`,
        `${raw}/docs/openapi.json`,
        `${raw}/api/openapi.json`,
        `${raw}/api/swagger.json`,
        `${raw}/v3/api-docs`,
        `${raw}/api-docs`,
      ];

      let lastError = "Could not discover OpenAPI specification at this URL.";
      let successfulParse: any = null;

      for (const candidate of candidateUrls) {
        try {
          const response = await axios.get(candidate, {
            headers: { Accept: "application/json, text/yaml, text/plain, */*" },
            timeout: 7000,
          });

          if (
            response.data &&
            (typeof response.data === "object" ||
              typeof response.data === "string")
          ) {
            const parsed = parseOpenApiDocument(response.data);
            if (parsed.success && parsed.apis.length > 0) {
              successfulParse = parsed;
              break;
            }
          }
        } catch (e: any) {
          lastError = e.message || lastError;
          if (
            raw.endsWith(".json") ||
            raw.endsWith(".yaml") ||
            raw.endsWith(".yml")
          ) {
            break;
          }
        }
      }

      if (!successfulParse) {
        showToast(
          `Could not find OpenAPI schema at ${raw}. Please ensure the URL serves openapi.json or upload the file.`,
          "error",
        );
        return;
      }

      setParsedApis(successfulParse.apis);
      setDocMeta({
        title: successfulParse.title,
        version: successfulParse.version,
        baseUrl: successfulParse.baseUrl,
      });
      setWarnings(successfulParse.warnings);
      applyInitialSelection(successfulParse.apis);
      showToast(
        `Discovered ${successfulParse.apis.length} endpoint(s) from OpenAPI specification!`,
        "success",
      );
    } catch (err: any) {
      showToast(
        `Failed to fetch OpenAPI URL: ${err.message || "Network or CORS error"}`,
        "error",
      );
    } finally {
      setIsLoadingUrl(false);
    }
  };

  // Handle File upload
  const handleFileUpload = (file: File) => {
    if (file.size > 10 * 1024 * 1024) { setImportError("Import files must be smaller than 10 MB."); return; }
    setImportError("");
    setParsedApis([]);
    setSelectedIds(new Set());
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (!content) return;

      if (activeTab === "openapi") {
        const parsed = parseOpenApiDocument(content);
        if (!parsed.success) {
          showToast(parsed.error || "Failed to parse OpenAPI file.", "error");
          return;
        }
        setParsedApis(parsed.apis);
        setDocMeta({
          title: parsed.title,
          version: parsed.version,
          baseUrl: parsed.baseUrl,
        });
        setWarnings(parsed.warnings);
        applyInitialSelection(parsed.apis);
        showToast(
          `Parsed ${parsed.apis.length} endpoint(s) from ${file.name}!`,
          "success",
        );
      } else {
        const parsed = parsePostmanCollection(content);
        if (!parsed.success) {
          showToast(
            parsed.error || "Failed to parse Postman collection.",
            "error",
          );
          return;
        }
        setParsedApis(parsed.apis);
        setDocMeta({
          collectionName: parsed.collectionName,
        });
        setWarnings(parsed.warnings);
        applyInitialSelection(parsed.apis);
        showToast(
          `Parsed ${parsed.apis.length} endpoint(s) from ${file.name}!`,
          "success",
        );
      }
    };
    reader.onerror = () => setImportError("The import file could not be read.");
    reader.readAsText(file);
  };

  // Handle Raw Paste Parse
  const handleParseRawText = () => {
    setParsedApis([]);
    setSelectedIds(new Set());
    setImportError("");
    if (!rawTextInput.trim()) {
      showToast("Please paste JSON or YAML content first.", "warning");
      return;
    }

    if (activeTab === "openapi") {
      const parsed = parseOpenApiDocument(rawTextInput);
      if (!parsed.success) {
        showToast(parsed.error || "Failed to parse OpenAPI content.", "error");
        return;
      }
      setParsedApis(parsed.apis);
      setDocMeta({
        title: parsed.title,
        version: parsed.version,
        baseUrl: parsed.baseUrl,
      });
      setWarnings(parsed.warnings);
      applyInitialSelection(parsed.apis);
      showToast(
        `Discovered ${parsed.apis.length} endpoint(s) from pasted schema!`,
        "success",
      );
    } else {
      const parsed = parsePostmanCollection(rawTextInput);
      if (!parsed.success) {
        showToast(
          parsed.error || "Failed to parse Postman collection.",
          "error",
        );
        return;
      }
      setParsedApis(parsed.apis);
      setDocMeta({
        collectionName: parsed.collectionName,
      });
      setWarnings(parsed.warnings);
      applyInitialSelection(parsed.apis);
      showToast(
        `Discovered ${parsed.apis.length} endpoint(s) from Postman collection!`,
        "success",
      );
    }
  };

  // Toggle selection
  const toggleSelectApi = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  // Toggle audience on an individual API
  const toggleApiAudience = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setParsedApis((prev) =>
      prev.map((api) =>
        api.id === id
          ? {
              ...api,
              audience: api.audience === "admin" ? "customer" : "admin",
            }
          : api,
      ),
    );
  };

  // Filtered APIs for display
  const displayedApis = parsedApis.filter((api) => {
    // Internal auth filter
    if (excludeInternalAuth && api.isInternalAuthRoute) return false;

    // Audience scope filter
    if (audienceScope === "customer" && api.audience === "admin") return false;
    if (audienceScope === "admin" && api.audience !== "admin") return false;

    // Search query
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      api.apiName.toLowerCase().includes(q) ||
      api.apiEndpoint.toLowerCase().includes(q) ||
      api.apiMethod.toLowerCase().includes(q)
    );
  });

  const handleAudienceScopeChange = (scope: "all" | "customer" | "admin") => {
    setAudienceScope(scope);
    const matching = parsedApis.filter((api) => {
      if (excludeInternalAuth && api.isInternalAuthRoute) return false;
      if (scope === "customer" && api.audience === "admin") return false;
      if (scope === "admin" && api.audience !== "admin") return false;
      return true;
    });
    setSelectedIds(new Set(matching.map((a) => a.id)));
  };

  const handleExcludeAuthChange = (exclude: boolean) => {
    setExcludeInternalAuth(exclude);
    const matching = parsedApis.filter((api) => {
      if (exclude && api.isInternalAuthRoute) return false;
      if (audienceScope === "customer" && api.audience === "admin")
        return false;
      if (audienceScope === "admin" && api.audience !== "admin") return false;
      return true;
    });
    setSelectedIds(new Set(matching.map((a) => a.id)));
  };

  const toggleSelectAll = () => {
    const displayedIds = displayedApis.map((a) => a.id);
    const allDisplayedSelected = displayedIds.every((id) =>
      selectedIds.has(id),
    );

    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allDisplayedSelected) {
        displayedIds.forEach((id) => next.delete(id));
      } else {
        displayedIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  // Final Import action - Strictly imports only displayed & selected APIs
  const handleFinalImport = async () => {
    if (importGuard.current) return;
    const selected = displayedApis.filter((api) => selectedIds.has(api.id));
    if (selected.length === 0) {
      setImportError("Select at least one API endpoint to import.");
      return;
    }
    importGuard.current = true;
    setImporting(true);
    setImportError("");
    try {
      await onImport(selected, allowReplace ? importMode : "append");
      if (closeOnImport) onClose();
    } catch (error) {
      setImportError(error instanceof Error ? error.message : "Could not prepare the selected APIs.");
    } finally {
      importGuard.current = false;
      setImporting(false);
    }
  };

  const getMethodBadgeClass = (method: string) => {
    switch (method) {
      case "GET":
        return styles.methodGet;
      case "POST":
        return styles.methodPost;
      case "PUT":
        return styles.methodPut;
      case "PATCH":
        return styles.methodPatch;
      case "DELETE":
        return styles.methodDelete;
      default:
        return styles.methodGet;
    }
  };

  return (
    <div className={styles.overlay} onClick={() => { if (!importGuard.current) onClose(); }}>
      <div
        ref={modalRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={modalTitleId}
        aria-busy={importing}
        tabIndex={-1}
        className={styles.modalContainer}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className={styles.modalHeader}>
          <div className={styles.headerInfo}>
            <div className={styles.headerIconWrapper}>
              <SparklesIcon size={20} color={colors.SuccessScreenIconBg} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 id={modalTitleId} className={styles.headerTitle}>{allowReplace ? "1-Click API Importer" : "Import APIs"}</h3>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                  OpenAPI / Postman
                </span>
              </div>
              <p className={styles.headerSubtitle}>
                {allowReplace ? "Import backend endpoints from OpenAPI / Swagger or a Postman collection." : "Select endpoints to append. Your saved APIs will not be replaced."}
              </p>
            </div>
          </div>
          <button
            type="button"
            className={styles.closeButton}
            onClick={() => { if (!importGuard.current) onClose(); }}
            disabled={importing}
            aria-label="Close modal"
          >
            <XMarkIcon size={18} color="currentColor" />
          </button>
        </div>

        {/* Primary Tabs */}
        <div className={styles.tabNav}>
          <button
            type="button"
            onClick={() => {
              setActiveTab("openapi");
              setParsedApis([]);
              setDocMeta(null);
            }}
            className={`${styles.tabBtn} ${activeTab === "openapi" ? styles.tabBtnActive : ""}`}
          >
            <ServerIcon size={15} color="currentColor" />
            <span>OpenAPI / Swagger (3.0, 3.1 & 2.0)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("postman");
              setParsedApis([]);
              setDocMeta(null);
            }}
            className={`${styles.tabBtn} ${activeTab === "postman" ? styles.tabBtnActive : ""}`}
          >
            <DatabaseIcon size={15} color="currentColor" />
            <span>Postman Collection (v2.0 & v2.1)</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className={styles.modalBody}>
          {/* Submode Switcher */}
          {activeTab === "openapi" ? (
            <div className={styles.subModeRow}>
              <button
                type="button"
                onClick={() => setOpenApiMode("url")}
                className={`${styles.subModeBtn} ${openApiMode === "url" ? styles.subModeBtnActive : ""}`}
              >
                Fetch from URL
              </button>
              <button
                type="button"
                onClick={() => setOpenApiMode("file")}
                className={`${styles.subModeBtn} ${openApiMode === "file" ? styles.subModeBtnActive : ""}`}
              >
                Upload File (.json / .yaml)
              </button>
              <button
                type="button"
                onClick={() => setOpenApiMode("paste")}
                className={`${styles.subModeBtn} ${openApiMode === "paste" ? styles.subModeBtnActive : ""}`}
              >
                Paste JSON / YAML
              </button>
            </div>
          ) : (
            <div className={styles.subModeRow}>
              <button
                type="button"
                onClick={() => setPostmanMode("file")}
                className={`${styles.subModeBtn} ${postmanMode === "file" ? styles.subModeBtnActive : ""}`}
              >
                Upload Collection File (.json)
              </button>
              <button
                type="button"
                onClick={() => setPostmanMode("paste")}
                className={`${styles.subModeBtn} ${postmanMode === "paste" ? styles.subModeBtnActive : ""}`}
              >
                Paste Collection JSON
              </button>
            </div>
          )}

          {/* Input Controls */}
          {activeTab === "openapi" && openApiMode === "url" && (
            <div className={styles.urlInputRow}>
              <input
                type="url"
                aria-label="OpenAPI specification URL"
                placeholder="e.g. https://api.carrental.com/openapi.json or http://localhost:5000"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                className={styles.inputField}
                onKeyDown={(e) => e.key === "Enter" && handleFetchUrl()}
              />
              <button
                type="button"
                onClick={handleFetchUrl}
                disabled={isLoadingUrl || !urlInput.trim()}
                className={styles.actionBtn}
              >
                {isLoadingUrl ? (
                  <>
                    <SpinnerIcon size={14} color="#ffffff" />
                    <span>Fetching...</span>
                  </>
                ) : (
                  <>
                    <BoltIcon size={14} color="#ffffff" />
                    <span>Fetch & Parse</span>
                  </>
                )}
              </button>
            </div>
          )}

          {((activeTab === "openapi" && openApiMode === "file") ||
            (activeTab === "postman" && postmanMode === "file")) && (
            <div
              className={styles.dropzone}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files[0];
                if (file) handleFileUpload(file);
              }}
              onClick={() => {
                const el = document.getElementById(fileInputId);
                if (el) el.click();
              }}
            >
              <input
                type="file"
                id={fileInputId}
                accept={
                  activeTab === "openapi"
                    ? ".json,.yaml,.yml,text/plain"
                    : ".json,text/plain"
                }
                className={viewStyles.layout1}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleFileUpload(file);
                }}
              />
              <div className="w-12 h-12 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-600 dark:text-blue-400 mb-1">
                <UploadIcon size={24} color="currentColor" />
              </div>
              <div className={styles.dropzoneTitle}>
                Click to browse or drag & drop{" "}
                {activeTab === "openapi"
                  ? "OpenAPI / Swagger file"
                  : "Postman collection"}
              </div>
              <div className={styles.dropzoneSub}>
                {activeTab === "openapi"
                  ? "Supports .json, .yaml, and .yml specifications up to 10MB"
                  : "Supports Postman v2.0 / v2.1 .json exports"}
              </div>
              <div className="flex items-center gap-2 mt-1">
                <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {activeTab === "openapi"
                    ? "OpenAPI 3.0 / 3.1"
                    : "Postman v2.1"}
                </span>
                <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  {activeTab === "openapi"
                    ? "Swagger 2.0"
                    : "Auto Schema Synthesis"}
                </span>
              </div>
            </div>
          )}

          {((activeTab === "openapi" && openApiMode === "paste") ||
            (activeTab === "postman" && postmanMode === "paste")) && (
            <div>
              <textarea
                className={styles.rawTextarea}
                aria-label={activeTab === "openapi" ? "OpenAPI specification" : "Postman collection JSON"}
                placeholder={
                  activeTab === "openapi"
                    ? 'openapi: "3.0.0"\ninfo:\n  title: "Sample API"\npaths:\n  /users:\n    get:\n      summary: "List Users"...'
                    : '{\n  "info": { "name": "Sample Postman Collection" },\n  "item": [ ... ]\n}'
                }
                value={rawTextInput}
                onChange={(e) => setRawTextInput(e.target.value)}
              />
              <div className={styles.pasteActionRow}>
                <button
                  type="button"
                  onClick={handleParseRawText}
                  disabled={!rawTextInput.trim()}
                  className={styles.actionBtn}
                >
                  <CodeIcon size={14} color="#ffffff" />
                  <span>Parse Specification</span>
                </button>
              </div>
            </div>
          )}

          {importError && <p className={styles.importError} role="alert">{importError}</p>}
          {/* Warnings Banner */}
          {warnings.length > 0 && (
            <div className={styles.warningBanner}>
              <SlidersIcon size={16} color="#eab308" />
              <div>
                {warnings.map((w, idx) => (
                  <div key={idx}>{w}</div>
                ))}
              </div>
            </div>
          )}

          {/* Parsed Results & Scope Filter Toolbar */}
          {parsedApis.length > 0 && (
            <div className={styles.previewSection}>
              {/* Audience Scope & Auth Filter Bar */}
              <div className={styles.filterToolbar}>
                <div
                  className={viewStyles.layout2}
                >
                  <span
                    className={viewStyles.text3}
                  >
                    Filter Scope:
                  </span>
                  <div className={styles.scopeFilterRow}>
                    <button
                      type="button"
                      onClick={() => handleAudienceScopeChange("all")}
                      className={`${styles.scopeFilterBtn} ${audienceScope === "all" ? styles.scopeFilterBtnActive : ""}`}
                    >
                      All APIs ({parsedApis.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAudienceScopeChange("customer")}
                      className={`${styles.scopeFilterBtn} ${audienceScope === "customer" ? styles.scopeFilterBtnActive : ""}`}
                    >
                      Customer / User (
                      {
                        parsedApis.filter(
                          (a) =>
                            a.audience !== "admin" &&
                            (!excludeInternalAuth || !a.isInternalAuthRoute),
                        ).length
                      }
                      )
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAudienceScopeChange("admin")}
                      className={`${styles.scopeFilterBtn} ${audienceScope === "admin" ? styles.scopeFilterBtnActive : ""}`}
                    >
                      Admin (
                      {
                        parsedApis.filter(
                          (a) =>
                            a.audience === "admin" &&
                            (!excludeInternalAuth || !a.isInternalAuthRoute),
                        ).length
                      }
                      )
                    </button>
                  </div>
                </div>

                <label className={styles.excludeAuthToggleRow}>
                  <input
                    type="checkbox"
                    checked={excludeInternalAuth}
                    onChange={(e) => handleExcludeAuthChange(e.target.checked)}
                    className={styles.excludeAuthCheckbox}
                  />
                  <span className={styles.excludeAuthLabel}>
                    Exclude internal auth endpoints (login, register, mfa,
                    logout)
                  </span>
                </label>
              </div>

              {/* Meta Header */}
              <div className={styles.previewHeader}>
                <div className={styles.metaBadgeRow}>
                  <span
                    className={`${styles.metaTag} ${styles.metaSelectedCount}`}
                  >
                    {displayedApis.filter((a) => selectedIds.has(a.id)).length}{" "}
                    of {displayedApis.length} selected
                  </span>
                </div>

                <div className={styles.headerControlsRight}>
                  <input
                    type="text"
                    aria-label="Filter imported endpoints"
                    placeholder="Filter endpoints..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className={styles.searchBox}
                  />
                  <button
                    type="button"
                    onClick={toggleSelectAll}
                    className={styles.secondaryBtn}
                  >
                    Toggle All
                  </button>
                </div>
              </div>

              {/* Endpoints List */}
              <div className={styles.endpointsList}>
                {displayedApis.map((api) => {
                  const isChecked = selectedIds.has(api.id);
                  const methodBadgeClass = getMethodBadgeClass(api.apiMethod);

                  return (
                    <div
                      key={api.id}
                      className={`${styles.endpointItem} ${isChecked ? styles.endpointItemSelected : ""}`}
                      onClick={() => toggleSelectApi(api.id)}
                    >
                      <div className={styles.endpointItemLeft}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectApi(api.id)}
                          onClick={(e) => e.stopPropagation()}
                    className={styles.endpointCheckbox}
                    aria-label={`Select ${api.apiName} ${api.apiMethod} ${api.apiEndpoint}`}
                  />
                        <span
                          className={`${styles.methodBadge} ${methodBadgeClass}`}
                        >
                          {api.apiMethod}
                        </span>
                        <div className={styles.endpointDetails}>
                          <span className={styles.endpointName}>
                            {api.apiName}
                          </span>
                          <span className={styles.endpointPath}>
                            {api.apiEndpoint}
                          </span>
                        </div>
                      </div>

                      <div className={styles.endpointBadges}>
                        <button
                          type="button"
                          onClick={(e) => toggleApiAudience(api.id, e)}
                          className={[styles.featureBadge, viewStyles.button10, (api.audience === "admin" ? viewStyles.button4 : viewStyles.button5), (api.audience === "admin" ? viewStyles.button6 : viewStyles.button7), (api.audience === "admin" ? viewStyles.button8 : viewStyles.button9)].filter(Boolean).join(" ")}
                          title="Click to toggle Customer / Admin audience"

                        >
                          {api.audience || "customer"} ⇄
                        </button>
                        {api.apiAuthType && api.apiAuthType !== "No Auth" && (
                          <span
                            className={`${styles.featureBadge} ${styles.authBadge}`}
                          >
                            {api.apiAuthType}
                          </span>
                        )}
                        {api.isRealtimeApi && (
                          <span
                            className={`${styles.featureBadge} ${styles.streamBadge}`}
                          >
                            Live Stream
                          </span>
                        )}
                        {(api.sampleResponse ||
                          (api as any).sampleresponse) && (
                          <span
                            className={`${styles.featureBadge} ${styles.sampleBadge}`}
                          >
                            Sample Attached ✓
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className={styles.modalFooter}>
          {parsedApis.length > 0 && hasExistingManualApis && allowReplace ? (
            <div className={styles.modeToggleGroup}>
              <label className={styles.modeRadio}>
                <input
                  type="radio"
                  name="importMode"
                  value="append"
                  checked={importMode === "append"}
                  onChange={() => setImportMode("append")}
                  className={styles.radioInput}
                />
                <span>Append to existing APIs</span>
              </label>
              <label className={styles.modeRadio}>
                <input
                  type="radio"
                  name="importMode"
                  value="replace"
                  checked={importMode === "replace"}
                  onChange={() => setImportMode("replace")}
                  className={styles.radioInput}
                />
                <span>Replace all APIs</span>
              </label>
            </div>
          ) : (
            <div />
          )}

          <div className={styles.footerActions}>
            <button
              type="button"
              onClick={() => { if (!importGuard.current) onClose(); }}
              disabled={importing}
              className={styles.secondaryBtn}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleFinalImport}
              disabled={
                importing || displayedApis.filter((a) => selectedIds.has(a.id)).length === 0
              }
              className={styles.actionBtn}
            >
              <CheckIcon size={14} color="#ffffff" />
              <span>
                {importing ? "Preparing import…" : <>Import {displayedApis.filter((a) => selectedIds.has(a.id)).length} Selected API(s)</>}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
