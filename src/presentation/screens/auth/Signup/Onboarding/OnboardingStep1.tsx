import viewStyles from "../../../../../styles/OnboardingStep1.presentation.module.css";
import React, { FC, useState } from "react";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { motion } from "motion/react";
import { useThemeStore, useAuthStore } from "../../../../../hooks";
import { verifySession } from "../../../../../adapters/api/authApi";
import {
  useSignupStore,
  parseJsonToRows,
  generateMockForApi,
} from "../../../../../infrastructure/store/signupStore";
import { stepTwoSchema } from "../../../../../infrastructure/validation/signupSchemas";
import { useSignupContext } from "../index";
import { OAuthCallbackGuide } from "../../../../components/common/OAuthCallbackGuide";
import {
  DatabaseIcon,
  TrashIcon,
  SlidersIcon,
  ServerIcon,
  KeyIcon,
  LockIcon,
  Plus,
  LeftArrowIcon,
  SparklesIcon,
  BoltIcon,
  CheckIcon,
  EyeIcon,
  ChevronDownIcon,
  SpinnerIcon,
  ShieldLockIcon,
  XMarkIcon,
  RefreshIcon,
  UploadIcon,
  HelpIcon,
  AlertCircleIcon,
  RightArrowIcon,
} from "../../../../../assets/icons";
import { showToast } from "../../../../../utils/toast";
import styles from "../../../../../styles/signup.module.css";
import { PostmanTableEditor } from "../../../../components/auth/PostmanTableEditor";
import { ApiImportModal } from "../../../../components/auth/ApiImportModal";
import { MultipartApiTest } from "../../../../components/api/MultipartApiTest";
import { SignupApiIssueList } from "../../../../components/auth/SignupApiIssueList";
import { signupApiAnchor } from "../../../../../domain/company/signupApiConfigurationError";
import recoveryStyles from "../../../../../styles/signupApiRecovery.module.css";

const OnboardingStep1: FC = () => {
  const navigate = useNavigate();
  const recoveryTarget = useLocation({ select: (location) => location.hash });
  const { triggerExitModal } = useSignupContext();
  const { colors } = useThemeStore();
  const {
    companyId,
    apisList,
    updateApiField,
    handleAddApi,
    handleDeleteApi,
    apiTestStates,
    apiSaveFailure,
    saveStatus,
    clearApiTestLogs,
    isStepTwoPending,
    handleTestApi,
    handleSaveSampleResponse,
    handleStepTwoSubmit,
    handleEndpointUrlChange,
    importApisBatch,
    stepOneData,
    autoGenerateAllMockSamples,
  } = useSignupStore();

  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const { user, setAuth } = useAuthStore();
  const effectiveCompanyId = companyId || user?.id || (user as any)?._id;

  React.useEffect(() => {
    let isMounted = true;
    if (!effectiveCompanyId) {
      // Quietly check if session can be verified from server/DB without showing any toasts!
      verifySession()
        .then((session) => {
          if (!isMounted) return;
          if (session?.user) {
            setAuth(session.user);
            useSignupStore.getState().syncFromUser?.(session.user);
          } else {
            // Silently redirect without any error toast
            navigate({ to: "/signup/company", replace: true });
          }
        })
        .catch(() => {
          if (!isMounted) return;
          // Silently redirect without any error toast
          navigate({ to: "/signup/company", replace: true });
        });
    } else if (!companyId && user) {
      useSignupStore.getState().syncFromUser?.(user);
    }
    return () => {
      isMounted = false;
    };
  }, [effectiveCompanyId, companyId, user, navigate, setAuth]);

  const [collapsedApiIds, setCollapsedApiIds] = useState<
    Record<string, boolean>
  >({});
  const [activeTabs, setActiveTabs] = useState<
    Record<string, "params" | "auth" | "headers" | "body">
  >({});
  const [showApiKeyMask, setShowApiKeyMask] = useState<Record<string, boolean>>(
    {},
  );
  const [showHelpGuide, setShowHelpGuide] = useState<Record<string, boolean>>(
    {},
  );
  const [uploadingSampleApiId, setUploadingSampleApiId] = useState<
    string | null
  >(null);
  const [sampleInputText, setSampleInputText] = useState("");
  const uploadDialogRef = React.useRef<HTMLDivElement>(null);
  const uploadCloseRef = React.useRef<HTMLButtonElement>(null);
  const uploadReturnFocusRef = React.useRef<HTMLElement | null>(null);

  React.useEffect(() => {
    if (!uploadingSampleApiId) return;

    uploadReturnFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const focusFrame = window.requestAnimationFrame(() => {
      uploadCloseRef.current?.focus();
    });

    const handleDialogKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setUploadingSampleApiId(null);
        return;
      }

      if (event.key !== "Tab" || !uploadDialogRef.current) return;
      const focusable = Array.from(
        uploadDialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleDialogKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", handleDialogKeyDown);
      uploadReturnFocusRef.current?.focus();
    };
  }, [uploadingSampleApiId]);

  const targetIndex = /^signup-api-[1-9]\d*$/.test(recoveryTarget) ? Number(recoveryTarget.slice("signup-api-".length)) - 1 : -1;
  const targetApiId = apisList[targetIndex]?.id;
  const focusApi = (apiIndex: number) => {
    const api = apisList[apiIndex];
    if (!api) return;
    setCollapsedApiIds((previous) => ({ ...previous, [api.id]: false }));
    document.getElementById(signupApiAnchor(apiIndex))?.focus();
  };

  React.useEffect(() => {
    if (targetApiId === undefined) return;
    setCollapsedApiIds((previous) => ({ ...previous, [targetApiId]: false }));
    document.getElementById(signupApiAnchor(targetIndex))?.focus();
  }, [targetApiId, targetIndex]);

  const toggleCollapse = (id: string) => {
    setCollapsedApiIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const getActiveTab = (
    apiId: string,
  ): "params" | "auth" | "headers" | "body" => {
    return activeTabs[apiId] || "params";
  };

  const setActiveTabForApi = (
    apiId: string,
    tab: "params" | "auth" | "headers" | "body",
  ) => {
    setActiveTabs((prev) => ({ ...prev, [apiId]: tab }));
  };

  const allApisTestedSuccessfully = apisList.every(
    (api) =>
      api.apiMethod !== "GET" || // Mutations (POST, PUT, DELETE, PATCH) never block progression!
      api.isTested ||
      api.isAnalyzed ||
      Boolean(api.sampleResponse) ||
      apiTestStates[api.id]?.status === "success",
  );

  const anyApiHasError = apisList.some(
    (api) => apiTestStates[api.id]?.status === "error",
  );

  const getButtonText = () => {
    if (isStepTwoPending) return "Saving...";
    if (anyApiHasError) return "Fix API Errors to Continue";
    if (!allApisTestedSuccessfully)
      return "Upload Samples or Click 'Auto-Fill' to Continue";
    return (
      <>
        Continue to Onboarding Step 2{" "}
        <RightArrowIcon size={14} color="currentColor" className={viewStyles.inlineIcon} />
      </>
    );
  };

  const handleStepTwoSubmitWithValidation = () => {
    const result = stepTwoSchema.safeParse(apisList);
    if (!result.success) {
      const errorMsg =
        result.error.issues[0]?.message || "Please fix validation errors.";
      showToast(errorMsg, "warning");
      return;
    }

    if (!allApisTestedSuccessfully) {
      showToast(
        "Please upload sample responses for GET APIs or click 'Auto-Fill All Samples ⚡' to continue.",
        "warning",
      );
      return;
    }

    handleStepTwoSubmit(navigate);
  };

  return (
    <motion.div
      key="signup-step-2"
      initial={{ opacity: 0, scale: 0.99 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.99 }}
      className={styles.step2Wrapper}
    >
      <div
        className={[styles.signupcard, viewStyles.surface1].filter(Boolean).join(" ")}

      >
        {/* Header Title & 1-Click Import Action */}
        <div className={styles.step2HeaderContainer}>
          <div className={styles.step2HeaderTextCol}>
            <h2
              className={[styles.headerTitle, viewStyles.heading2].filter(Boolean).join(" ")}

            >
              API Configuration
            </h2>
            <p className={[styles.headerDesc, viewStyles.paragraph3].filter(Boolean).join(" ")} >
              Define how your backend communicates with your services. Specify
              endpoints without query parameters, configure authentication
              protocols, or import all your routes instantly via OpenAPI /
              Postman.
            </p>
          </div>
          <p className={recoveryStyles.saveStatus} role="status">{saveStatus === "saving" ? "Saving API configuration…" : saveStatus === "saved" ? "API configuration saved" : saveStatus === "error" ? "Latest changes aren’t saved to the workspace" : ""}</p>
        </div>

        {apiSaveFailure && <section className={recoveryStyles.summary} aria-labelledby="signup-api-save-error">
          <h3 id="signup-api-save-error">Could not save API configuration</h3>
          <p role="alert">{apiSaveFailure.message}</p>
          <SignupApiIssueList issues={apiSaveFailure.issues} apis={apisList} onSelect={focusApi} />
        </section>}

        {apisList.map((api, index) => {
          const activeTab = getActiveTab(api.id);
          const isCollapsed = Boolean(collapsedApiIds[api.id]);
          const issue = apiSaveFailure?.issues.find(({ apiIndex }) => apiIndex === index);
          const anchor = signupApiAnchor(index);

          return (
            <div
              key={`${api.id}-${index}`}
              id={anchor}
              role="group"
              tabIndex={-1}
              aria-label={`API #${index + 1}${api.apiName ? ` — ${api.apiName}` : ""}`}
              aria-describedby={issue ? `${anchor}-error` : undefined}
              className={[styles.apiBlock, viewStyles.surface4, recoveryStyles.rowTarget].filter(Boolean).join(" ")}
            >
              {/* Top Block Header */}
              <div
                className={[styles.apiBlockHeader, (isCollapsed ? viewStyles.element5 : viewStyles.element6)].filter(Boolean).join(" ")}

              >
                <div className={styles.apiAccordionHeader}>
                  <span className={viewStyles.layout7} >
                    <DatabaseIcon size={16} color={colors.IconColor} />
                  </span>
                  <span
                    className={[styles.apiBlockTitle, viewStyles.text8].filter(Boolean).join(" ")}

                  >
                    API Connection #{index + 1}
                  </span>
                  <span
                    className={viewStyles.element9}
                    data-method={api.apiMethod || "GET"}
                  >
                    {api.apiMethod || "GET"}
                  </span>
                  {api.apiName && (
                    <span
                      className={viewStyles.text10}
                    >
                      {api.apiName}
                    </span>
                  )}
                  {api.apiEndpoint && (
                    <span
                      className={viewStyles.text11}
                    >
                      {api.apiEndpoint}
                    </span>
                  )}
                </div>

                <div
                  className={viewStyles.layout12}
                >
                  <button
                    type="button"
                    onClick={() => toggleCollapse(api.id)}
                    className={styles.apiAccordionButton}
                    aria-expanded={!isCollapsed}
                    aria-controls={`${anchor}-panel`}
                  >
                    <span>{isCollapsed ? "Expand" : "Collapse"}</span>
                    <span
                      className={`${styles.apiAccordionChevron} ${
                        isCollapsed
                          ? styles.apiAccordionChevronCollapsed
                          : ""
                      }`}
                      aria-hidden="true"
                    >
                      <ChevronDownIcon size={14} color="currentColor" />
                    </span>
                  </button>

                  {apisList.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteApi(api.id, index);
                      }}
                      className={styles.deleteBtn}
                    >
                      <TrashIcon size={13} color="currentColor" />
                      <span>Delete API</span>
                    </button>
                  )}
                </div>
              </div>

              {issue && <p id={`${anchor}-error`} className={recoveryStyles.rowIssue}>{issue.message}</p>}
              {!isCollapsed && (
                <div id={`${anchor}-panel`} className={styles.apiBlockBody}>
                  {/* Section 1: API Name */}
                  <div>
                    <label
                      className={[styles.fieldLabel, viewStyles.text13].filter(Boolean).join(" ")}

                    >
                      API Name{" "}
                      <span className={viewStyles.text14} >*</span>
                    </label>
                    <div className={styles.inputRelative}>
                      <span className={styles.inputIconLeft}>
                        <SlidersIcon size={14} color={colors.IconColor} />
                      </span>
                      <input
                        type="text"
                        placeholder="e.g. Order / Checkout API"
                        value={api.apiName}
                        onChange={(e) =>
                          updateApiField(api.id, "apiName", e.target.value)
                        }
                        className={[styles.inputWithIcon, viewStyles.text15].filter(Boolean).join(" ")}

                      />
                    </div>
                  </div>

                  {/* Section 2: HTTP Method & Postman Endpoint URL Bar */}
                  <div
                    className={viewStyles.layout16}
                  >
                    <div className={styles.endpointHeader}>
                      <label
                        className={[styles.fieldLabel, viewStyles.text17].filter(Boolean).join(" ")}

                      >
                        HTTP Method & Endpoint{" "}
                        <span className={viewStyles.text18} >*</span>
                      </label>
                    </div>

                    {/* Postman URL Request Bar */}
                    <div
                      className={[styles.requestBar, viewStyles.surface19].filter(Boolean).join(" ")}

                    >
                      {/* Method Selector Badge */}
                      <div
                        className={[styles.methodSelectWrapper, viewStyles.element20].filter(Boolean).join(" ")}

                      >
                        <select
                          value={api.apiMethod}
                          onChange={(e) => {
                            const newMethod = e.target.value as any;
                            updateApiField(api.id, "apiMethod", newMethod);
                            if (
                              (newMethod === "GET" || newMethod === "DELETE") &&
                              getActiveTab(api.id) === "body"
                            ) {
                              setActiveTabForApi(api.id, "params");
                            }
                          }}
                          className={[styles.methodSelect, viewStyles.text21].filter(Boolean).join(" ")}

                        >
                          <option value="GET">GET</option>
                          <option value="POST">POST</option>
                          <option value="PUT">PUT</option>
                          <option value="PATCH">PATCH</option>
                          <option value="DELETE">DELETE</option>
                        </select>
                        <span className={styles.selectArrow}>
                          <ChevronDownIcon size={12} color={colors.TextBody} />
                        </span>
                      </div>

                      {/* Protocol Prefix */}
                      <div
                        className={[styles.protocolPrefix, viewStyles.text22].filter(Boolean).join(" ")}

                      >
                        <ServerIcon size={13} color={colors.IconColor} />
                        <span>https://</span>
                      </div>

                      {/* Endpoint URL Input */}
                      <div className={styles.urlInputWrapper}>
                        <input
                          type="text"
                          placeholder="api.domain.com/v1/forecast.json"
                          value={(api.apiEndpoint || "").replace(
                            /^https?:\/\//,
                            "",
                          )}
                          onChange={(e) =>
                            handleEndpointUrlChange(api.id, e.target.value)
                          }
                          className={[styles.urlInput, viewStyles.text23].filter(Boolean).join(" ")}

                        />
                      </div>

                      {/* Upload Sample Response Button */}
                      <div
                        className={[styles.testBtnWrapper, viewStyles.element24].filter(Boolean).join(" ")}

                      >
                        <button
                          type="button"
                          onClick={() => {
                            const rawSample =
                              api.sampleResponse ||
                              (api as any).sampleresponse ||
                              "";
                            let formatted = "";
                            if (typeof rawSample === "string") {
                              formatted = rawSample;
                            } else if (
                              rawSample &&
                              typeof rawSample === "object"
                            ) {
                              try {
                                formatted = JSON.stringify(rawSample, null, 2);
                              } catch {
                                formatted = String(rawSample);
                              }
                            }
                            setUploadingSampleApiId(api.id);
                            setSampleInputText(formatted);
                          }}
                          disabled={api.bodyMode !== "multipart" && (
                            api.isTested ||
                            api.isAnalyzed ||
                            apiTestStates[api.id]?.status === "success"
                          )}
                          className={[styles.testBtn, viewStyles.button31, (api.isTested ||
                              api.isAnalyzed ||
                              apiTestStates[api.id]?.status === "success" ? viewStyles.button25 : viewStyles.button26), (api.isTested ||
                              api.isAnalyzed ||
                              apiTestStates[api.id]?.status === "success" ? viewStyles.button27 : viewStyles.button28), (api.isTested || api.isAnalyzed ? viewStyles.button29 : viewStyles.button30)].filter(Boolean).join(" ")}

                        >
                          {api.bodyMode === "multipart" ? (
                            <>
                              <UploadIcon size={13} color={colors.UploadSampleBtnText} />
                              <span>{api.sampleResponse ? "Edit Response Sample" : "Upload Sample"}</span>
                            </>
                          ) : api.isTested ||
                          api.isAnalyzed ||
                          apiTestStates[api.id]?.status === "success" ? (
                            <>
                              <CheckIcon
                                size={13}
                                color={colors.TestApiBtnText}
                              />
                              <span>Sample Analyzed</span>
                            </>
                          ) : (
                            <>
                              <UploadIcon
                                size={13}
                                color={colors.UploadSampleBtnText}
                              />
                              <span>Upload Sample</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Target Audience Toggle */}
                  <div>
                    <label
                      className={[styles.fieldLabel, viewStyles.layout32].filter(Boolean).join(" ")}

                    >
                      Target Audience
                    </label>
                    <div className={viewStyles.layout33} >
                      {(["customer", "admin"] as const).map((aud) => (
                        <button
                          key={aud}
                          type="button"
                          onClick={() =>
                            updateApiField(api.id, "audience", aud)
                          }
                          className={[viewStyles.button38, ((api.audience || "customer") === aud ? viewStyles.button34 : viewStyles.button35), ((api.audience || "customer") === aud ? viewStyles.button36 : viewStyles.button37)].filter(Boolean).join(" ")}
                        >
                          {aud}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Section 2.5: Checkout API Toggle, Audience Selector & Redirect URLs (Only visible for POST method) */}
                  {api.apiMethod === "POST" && (
                    <div
                      className={viewStyles.layout39}
                    >
                      <div
                        className={viewStyles.layout40}
                      >
                        <input
                          type="checkbox"
                          id={`checkout-toggle-${api.id}`}
                          checked={Boolean(api.isCheckoutApi)}
                          onChange={(e) =>
                            updateApiField(
                              api.id,
                              "isCheckoutApi",
                              e.target.checked,
                            )
                          }
                          className={viewStyles.element41}
                        />
                        <label
                          htmlFor={`checkout-toggle-${api.id}`}
                          className={[styles.fieldLabel, viewStyles.text42].filter(Boolean).join(" ")}

                        >
                          Is this a Checkout / Order Creation API?
                        </label>
                      </div>

                      {api.isCheckoutApi && (
                        <div
                          className={viewStyles.layout43}
                        >
                          {/* Official Web Checkout URL */}
                          {((stepOneData.targetPlatform || "web") === "web" ||
                            (stepOneData.targetPlatform || "web") ===
                              "both") && (
                            <div>
                              <label
                                className={[styles.fieldLabel, viewStyles.text44].filter(Boolean).join(" ")}

                              >
                                Official Web Checkout Redirect URL (Optional)
                              </label>
                              <input
                                type="text"
                                placeholder="e.g. https://yourapp.com/api/checkout"
                                value={
                                  api.webCheckoutUrl ||
                                  api.apiCheckoutTemplate ||
                                  ""
                                }
                                onChange={(e) =>
                                  updateApiField(
                                    api.id,
                                    "webCheckoutUrl",
                                    e.target.value,
                                  )
                                }
                                className={[styles.urlInput, viewStyles.text45].filter(Boolean).join(" ")}

                              />
                            </div>
                          )}

                          {/* Mobile App Deep Link Scheme */}
                          {((stepOneData.targetPlatform || "web") ===
                            "mobile" ||
                            (stepOneData.targetPlatform || "web") ===
                              "both") && (
                            <div>
                              <label
                                className={[styles.fieldLabel, viewStyles.text46].filter(Boolean).join(" ")}

                              >
                                Mobile App Deep Link Scheme (Optional)
                              </label>
                              <input
                                type="text"
                                placeholder="e.g. yourapp://checkout"
                                value={api.mobileDeepLink || ""}
                                onChange={(e) =>
                                  updateApiField(
                                    api.id,
                                    "mobileDeepLink",
                                    e.target.value,
                                  )
                                }
                                className={[styles.urlInput, viewStyles.text47].filter(Boolean).join(" ")}

                              />
                            </div>
                          )}
                        </div>
                      )}

                      {/* Real-time / Live Stream (WebSocket / SSE) Option */}
                      <div className={styles.realtimeToggleRow}>
                        <input
                          type="checkbox"
                          id={`realtime-toggle-${api.id}`}
                          checked={Boolean(api.isRealtimeApi)}
                          onChange={(e) =>
                            updateApiField(
                              api.id,
                              "isRealtimeApi",
                              e.target.checked,
                            )
                          }
                          className={[styles.realtimeCheckbox, viewStyles.element48].filter(Boolean).join(" ")}

                        />
                        <label
                          htmlFor={`realtime-toggle-${api.id}`}
                          className={[styles.realtimeLabel, viewStyles.text49].filter(Boolean).join(" ")}

                        >
                          <BoltIcon size={14} color="currentColor" className={viewStyles.inlineIcon} />{" "}
                          Does this API provide Live / Real-Time updates
                          (WebSocket or SSE)?
                        </label>
                      </div>

                      {api.isRealtimeApi && (
                        <div
                          className={[styles.realtimeInputContainer, viewStyles.element50].filter(Boolean).join(" ")}

                        >
                          <div>
                            <label
                              className={[styles.fieldLabel, viewStyles.text51].filter(Boolean).join(" ")}

                            >
                              WebSocket / SSE Stream URL
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. wss://api.company.com/ws/feed or https://api.company.com/events"
                              value={api.streamUrl || ""}
                              onChange={(e) =>
                                updateApiField(
                                  api.id,
                                  "streamUrl",
                                  e.target.value,
                                )
                              }
                              className={[styles.realtimeStreamInput, viewStyles.text52].filter(Boolean).join(" ")}

                            />
                            <span
                              className={[styles.realtimeHelpText, viewStyles.text53].filter(Boolean).join(" ")}

                            >
                              The widget will connect directly to this stream to
                              receive live tickers, chart points, and real-time
                              record updates.
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Section 3: Postman Request Config & AI Response Inspector */}
                  <div className={styles.configGrid}>
                    {/* Left Column (7 Cols): Request Tabs (Params, Auth, Headers, Body) */}
                    <div className={styles.requestCol}>
                      {/* Postman Tab Bar */}
                      <div
                        className={[styles.tabBar, viewStyles.element54].filter(Boolean).join(" ")}

                      >
                        <button
                          type="button"
                          onClick={() => setActiveTabForApi(api.id, "params")}
                          className={[`${styles.tabBtn} ${
                            activeTab === "params" ? styles.tabActive : ""
                          }`, (activeTab === "params" ? viewStyles.button55 : viewStyles.button56), (activeTab === "params" ? viewStyles.button57 : viewStyles.button58)].filter(Boolean).join(" ")}

                        >
                          <span>Params</span>
                          <span
                            className={[styles.tabBadge, viewStyles.text59].filter(Boolean).join(" ")}

                          >
                            {
                              parseJsonToRows(api.apiQueryParams).filter((r) =>
                                r.key.trim(),
                              ).length
                            }
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setActiveTabForApi(api.id, "auth")}
                          className={[`${styles.tabBtn} ${
                            activeTab === "auth" ? styles.tabActive : ""
                          }`, (activeTab === "auth" ? viewStyles.button60 : viewStyles.button61), (activeTab === "auth" ? viewStyles.button62 : viewStyles.button63)].filter(Boolean).join(" ")}

                        >
                          <span>Authorization</span>
                          {api.apiAuthType !== "No Auth" && (
                            <span
                              className={styles.authEnabledDot}
                              title="Auth Enabled"
                            />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setActiveTabForApi(api.id, "headers")}
                          className={[`${styles.tabBtn} ${
                            activeTab === "headers" ? styles.tabActive : ""
                          }`, (activeTab === "headers" ? viewStyles.button64 : viewStyles.button65), (activeTab === "headers" ? viewStyles.button66 : viewStyles.button67)].filter(Boolean).join(" ")}

                        >
                          <span>Headers</span>
                          <span
                            className={[styles.tabBadge, viewStyles.text68].filter(Boolean).join(" ")}

                          >
                            {
                              parseJsonToRows(api.apiHeaders).filter((r) =>
                                r.key.trim(),
                              ).length
                            }
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setActiveTabForApi(api.id, "body")}
                          disabled={
                            api.apiMethod === "GET" ||
                            api.apiMethod === "DELETE"
                          }
                          className={[`${styles.tabBtn} ${
                            activeTab === "body" ? styles.tabActive : ""
                          }`, (activeTab === "body" ? viewStyles.button69 : viewStyles.button70), (api.apiMethod === "GET" ||
                              api.apiMethod === "DELETE" ? viewStyles.button71 : viewStyles.button72), (api.apiMethod === "GET" ||
                              api.apiMethod === "DELETE" ? viewStyles.button73 : viewStyles.button74), (api.apiMethod !== "GET" && api.apiMethod !== "DELETE" && activeTab === "body" ? viewStyles.bodyTabActive : viewStyles.bodyTabMuted)].filter(Boolean).join(" ")}
                        >
                          <span>Body</span>
                          <span className={styles.jsonBodyPill}>JSON</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setShowHelpGuide((prev) => ({
                              ...prev,
                              [api.id]: !prev[api.id],
                            }))
                          }
                          className={[viewStyles.button77, (showHelpGuide[api.id] ? viewStyles.button75 : viewStyles.button76)].filter(Boolean).join(" ")}
                          title="Toggle tab guide"
                        >
                          <HelpIcon size={14} color={colors.BrandIndigo} />
                          <span>Help</span>
                        </button>
                      </div>

                      {showHelpGuide[api.id] && (
                        <div
                          className={viewStyles.layout78}
                        >
                          <span className={viewStyles.element79} >
                            <HelpIcon size={16} color={colors.BrandIndigo} />
                          </span>
                          <div>
                            <strong>
                              {activeTab === "params" && "Params Tab Guide"}
                              {activeTab === "auth" &&
                                "Authorization Tab Guide"}
                              {activeTab === "headers" && "Headers Tab Guide"}
                              {activeTab === "body" && "Body Tab Guide"}
                            </strong>
                            <p
                              className={viewStyles.paragraph80}
                            >
                              {activeTab === "params" &&
                                "Query parameters are appended to your URL endpoint (e.g. ?q=search&limit=10). Toggle 'Dynamic (AI)' so ChatGPT can automatically supply values based on user chat queries."}
                              {activeTab === "auth" &&
                                "Select the authentication type required by your endpoint (No Auth, API Key, Bearer Token, or OAuth 2.0). Credentials are stored encrypted and injected by our server-side MCP bridge."}
                              {activeTab === "headers" &&
                                "Specify custom HTTP headers sent with every request (e.g. Accept-Language, X-Client-Version)."}
                              {activeTab === "body" &&
                                "Define the JSON request payload expected by your POST, PUT, or PATCH endpoints. GET and DELETE endpoints do not take request bodies."}
                            </p>
                          </div>
                        </div>
                      )}

                      {/* 3-Fail Fallback Warning Banner */}
                      {(apiTestStates[api.id]?.failCount || 0) >= 3 && (
                        <div
                          className={viewStyles.text81}
                        >
                          <AlertCircleIcon size={14} color="currentColor" className={viewStyles.inlineIcon} />{" "}
                          <strong>3 Live Tests Failed</strong> (likely due to
                          CORS or Network restrictions). Live testing is
                          disabled. Please switch to the{" "}
                          <strong>Body / Sample Response</strong> tab below,
                          paste your expected JSON response, and click{" "}
                          <strong>Analyze Sample JSON</strong>.
                        </div>
                      )}

                      {/* Tab Content */}
                      <div className={viewStyles.element82} >
                        {activeTab === "params" && (
                          <PostmanTableEditor
                            api={api}
                            field="apiQueryParams"
                            title="Query & Path Parameters"
                            description="Parameters added here are automatically appended to your endpoint. Toggle 'Dynamic (AI)' to let ChatGPT supply parameters at runtime based on user chat queries."
                            showDynamicToggle={true}
                            colors={colors}
                            updateApiField={updateApiField}
                            stepOneData={stepOneData}
                          />
                        )}

                        {activeTab === "headers" && (
                          <PostmanTableEditor
                            api={api}
                            field="apiHeaders"
                            title="Custom HTTP Headers"
                            description="Add custom headers sent with every request (e.g. Accept-Language, X-User-Id, custom metadata)."
                            showDynamicToggle={false}
                            colors={colors}
                            updateApiField={updateApiField}
                          />
                        )}

                        {activeTab === "auth" && (
                          <div
                            className={[styles.authContainer, viewStyles.surface83].filter(Boolean).join(" ")}

                          >
                            <div>
                              <label
                                className={[styles.fieldLabel, viewStyles.text84].filter(Boolean).join(" ")}

                              >
                                Authentication Type{" "}
                                <span className={viewStyles.text85} >
                                  *
                                </span>
                              </label>
                              <div className={styles.authGrid}>
                                {[
                                  "No Auth",
                                  "API Key",
                                  "Bearer Token",
                                  "Basic Auth",
                                  "OAuth 2.0",
                                ].map((authOption) => (
                                  <button
                                    key={authOption}
                                    type="button"
                                    onClick={() => {
                                      if (api.apiAuthType === authOption) return;
                                      updateApiField(api.id, "apiAuthType", authOption);
                                      if (authOption === "Basic Auth") {
                                        updateApiField(api.id, "apiAuthHeader", "Authorization");
                                      } else if (authOption === "Bearer Token") {
                                        updateApiField(api.id, "apiAuthHeader", "Authorization");
                                        const cur = api.apiCredentials || "";
                                        if (cur.includes(":") || cur.startsWith("Basic ")) {
                                          updateApiField(api.id, "apiCredentials", "");
                                        }
                                      } else if (authOption === "API Key") {
                                        if (!api.apiAuthHeader || api.apiAuthHeader === "Authorization") {
                                          updateApiField(api.id, "apiAuthHeader", "X-API-Key");
                                        }
                                        const cur = api.apiCredentials || "";
                                        if (cur.includes(":") || cur.startsWith("Basic ")) {
                                          updateApiField(api.id, "apiCredentials", "");
                                        }
                                      }
                                    }}
                                    className={[styles.authTypeBtn, (api.apiAuthType === authOption ? viewStyles.button86 : viewStyles.button87), (api.apiAuthType === authOption ? viewStyles.button88 : viewStyles.button89), (api.apiAuthType === authOption ? viewStyles.button90 : viewStyles.button91)].filter(Boolean).join(" ")}

                                  >
                                    <KeyIcon
                                      size={13}
                                      color={
                                        api.apiAuthType === authOption
                                          ? colors.BrandIndigo
                                          : colors.IconColor
                                      }
                                    />
                                    <span>{authOption}</span>
                                  </button>
                                ))}
                              </div>
                            </div>

                            {api.apiAuthType === "No Auth" && (
                              <div
                                className={[styles.noAuthBanner, viewStyles.text92].filter(Boolean).join(" ")}

                              >
                                <div
                                  className={viewStyles.text93}
                                >
                                  No Authentication Required
                                </div>
                                <p
                                  className={viewStyles.paragraph94}
                                >
                                  This endpoint is public and does not require
                                  credentials, bearer tokens, or API keys.
                                </p>
                              </div>
                            )}

                            {api.apiAuthType === "Bearer Token" && (
                              <div
                                className={viewStyles.layout95}
                              >
                                <div>
                                  <label
                                    className={[styles.fieldLabel, viewStyles.text96].filter(Boolean).join(" ")}

                                  >
                                    Bearer Token{" "}
                                    <span className={viewStyles.text97} >
                                      *
                                    </span>
                                  </label>
                                  <div className={styles.inputRelative}>
                                    <span className={styles.inputIconLeft}>
                                      <LockIcon
                                        size={14}
                                        color={colors.IconColor}
                                      />
                                    </span>
                                    <input
                                      type={
                                        showApiKeyMask[api.id]
                                          ? "text"
                                          : "password"
                                      }
                                      placeholder="e.g. eyJhbGciOiJIUzI1NiIsIn..."
                                      value={
                                        api.bearerToken !== undefined
                                          ? api.bearerToken
                                          : api.apiCredentials?.includes(":") || api.apiCredentials?.startsWith("Basic ")
                                            ? ""
                                            : api.apiCredentials || ""
                                      }
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        updateApiField(api.id, "bearerToken", val);
                                        updateApiField(api.id, "apiCredentials", val);
                                        updateApiField(api.id, "apiAuthHeader", "Authorization");
                                      }}
                                      className={[styles.inputWithIcon, viewStyles.text98].filter(Boolean).join(" ")}

                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setShowApiKeyMask((prev) => ({
                                          ...prev,
                                          [api.id]: !prev[api.id],
                                        }))
                                      }
                                      className={styles.passwordToggleBtn}
                                    >
                                      <EyeIcon
                                        size={14}
                                        color={colors.IconColor}
                                      />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}

                            {api.apiAuthType === "Basic Auth" && (
                              <div
                                className={viewStyles.layout99}
                              >
                                <div className={styles.authInputGrid}>
                                  <div>
                                    <label
                                      className={[styles.fieldLabel, viewStyles.text100].filter(Boolean).join(" ")}

                                    >
                                      Username or Email{" "}
                                      <span className={viewStyles.text101} >
                                        *
                                      </span>
                                    </label>
                                    <div className={styles.inputRelative}>
                                      <span className={styles.inputIconLeft}>
                                        <SlidersIcon
                                          size={14}
                                          color={colors.IconColor}
                                        />
                                      </span>
                                      <input
                                        type="text"
                                        placeholder="e.g. user@example.com"
                                        value={
                                          api.basicUsername !== undefined
                                            ? api.basicUsername
                                            : api.apiCredentials?.includes(":")
                                              ? api.apiCredentials.split(":")[0]
                                              : ""
                                        }
                                        onChange={(e) => {
                                          const user = e.target.value;
                                          const pass =
                                            api.basicPassword !== undefined
                                              ? api.basicPassword
                                              : api.apiCredentials?.includes(":")
                                                ? api.apiCredentials.split(":").slice(1).join(":")
                                                : "";
                                          updateApiField(api.id, "basicUsername", user);
                                          updateApiField(api.id, "apiCredentials", `${user}:${pass}`);
                                          updateApiField(api.id, "apiAuthHeader", "Authorization");
                                        }}
                                        className={[styles.inputWithIcon, viewStyles.text102].filter(Boolean).join(" ")}

                                      />
                                    </div>
                                  </div>
                                  <div>
                                    <label
                                      className={[styles.fieldLabel, viewStyles.text103].filter(Boolean).join(" ")}

                                    >
                                      Password or API Token{" "}
                                      <span className={viewStyles.text104} >
                                        *
                                      </span>
                                    </label>
                                    <div className={styles.inputRelative}>
                                      <span className={styles.inputIconLeft}>
                                        <LockIcon
                                          size={14}
                                          color={colors.IconColor}
                                        />
                                      </span>
                                      <input
                                        type={
                                          showApiKeyMask[api.id]
                                            ? "text"
                                            : "password"
                                        }
                                        placeholder="e.g. Jira API Token or Password"
                                        value={
                                          api.basicPassword !== undefined
                                            ? api.basicPassword
                                            : api.apiCredentials?.includes(":")
                                              ? api.apiCredentials.split(":").slice(1).join(":")
                                              : ""
                                        }
                                        onChange={(e) => {
                                          const pass = e.target.value;
                                          const user =
                                            api.basicUsername !== undefined
                                              ? api.basicUsername
                                              : api.apiCredentials?.includes(":")
                                                ? api.apiCredentials.split(":")[0]
                                                : "";
                                          updateApiField(api.id, "basicPassword", pass);
                                          updateApiField(api.id, "apiCredentials", `${user}:${pass}`);
                                          updateApiField(api.id, "apiAuthHeader", "Authorization");
                                        }}
                                        className={[styles.inputWithIcon, viewStyles.text105].filter(Boolean).join(" ")}

                                      />
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setShowApiKeyMask((prev) => ({
                                            ...prev,
                                            [api.id]: !prev[api.id],
                                          }))
                                        }
                                        className={styles.passwordToggleBtn}
                                      >
                                        <EyeIcon
                                          size={14}
                                          color={colors.IconColor}
                                        />
                                      </button>
                                    </div>
                                  </div>
                                </div>
                                <div
                                  className={viewStyles.layout106}
                                >
                                  <ShieldLockIcon size={13} color={colors.BrandIndigo} />
                                  <span>
                                    Automatically transmitted via <code>Authorization: Basic &lt;base64&gt;</code>. Ideal for Jira, Confluence, and GitHub.
                                  </span>
                                </div>
                              </div>
                            )}

                            {api.apiAuthType === "API Key" && (
                              <div className={styles.authInputGrid}>
                                <div>
                                  <label
                                    className={[styles.fieldLabel, viewStyles.text107].filter(Boolean).join(" ")}

                                  >
                                    Header Name{" "}
                                    <span className={viewStyles.text108} >
                                      *
                                    </span>
                                  </label>
                                  <div className={styles.inputRelative}>
                                    <span className={styles.inputIconLeft}>
                                      <SlidersIcon
                                        size={14}
                                        color={colors.IconColor}
                                      />
                                    </span>
                                    <input
                                      type="text"
                                      placeholder="e.g. X-API-Key or Authorization"
                                      value={
                                        api.apiAuthHeader && api.apiAuthHeader !== "Authorization"
                                          ? api.apiAuthHeader
                                          : api.apiAuthHeader || "X-API-Key"
                                      }
                                      onChange={(e) =>
                                        updateApiField(
                                          api.id,
                                          "apiAuthHeader",
                                          e.target.value,
                                        )
                                      }
                                      className={[styles.inputWithIcon, viewStyles.text109].filter(Boolean).join(" ")}

                                    />
                                  </div>
                                </div>
                                <div>
                                  <label
                                    className={[styles.fieldLabel, viewStyles.text110].filter(Boolean).join(" ")}

                                  >
                                    API Key Value{" "}
                                    <span className={viewStyles.text111} >
                                      *
                                    </span>
                                  </label>
                                  <div className={styles.inputRelative}>
                                    <span className={styles.inputIconLeft}>
                                      <LockIcon
                                        size={14}
                                        color={colors.IconColor}
                                      />
                                    </span>
                                    <input
                                      type={
                                        showApiKeyMask[api.id]
                                          ? "text"
                                          : "password"
                                      }
                                      placeholder="e.g. 39e38d5b03284e..."
                                      value={
                                        api.apiKeyVal !== undefined
                                          ? api.apiKeyVal
                                          : api.apiCredentials?.includes(":") || api.apiCredentials?.startsWith("Basic ")
                                            ? ""
                                            : api.apiCredentials || ""
                                      }
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        updateApiField(api.id, "apiKeyVal", val);
                                        updateApiField(api.id, "apiCredentials", val);
                                      }}
                                      className={[styles.inputWithIcon, viewStyles.text112].filter(Boolean).join(" ")}

                                    />
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setShowApiKeyMask((prev) => ({
                                          ...prev,
                                          [api.id]: !prev[api.id],
                                        }))
                                      }
                                      className={styles.passwordToggleBtn}
                                    >
                                      <EyeIcon
                                        size={14}
                                        color={colors.IconColor}
                                      />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}

                            {api.apiAuthType === "OAuth 2.0" && (
                              <div
                                className={viewStyles.layout113}
                              >
                                <div
                                  className={viewStyles.layout114}
                                >
                                  <input
                                    type="checkbox"
                                    id={`user-oauth-toggle-${api.id}`}
                                    checked={Boolean(api.isUserOAuth)}
                                    onChange={(e) =>
                                      updateApiField(
                                        api.id,
                                        "isUserOAuth",
                                        e.target.checked,
                                      )
                                    }
                                    className={viewStyles.element115}
                                  />
                                  <label
                                    htmlFor={`user-oauth-toggle-${api.id}`}
                                    className={[styles.fieldLabel, viewStyles.text116].filter(Boolean).join(" ")}

                                  >
                                    Requires End-User Authorization (User OAuth
                                    2.0 PKCE)
                                  </label>
                                </div>

                                {Boolean(api.isUserOAuth) && (
                                  <div>
                                    <OAuthCallbackGuide compact />
                                    <label
                                      className={[styles.fieldLabel, viewStyles.text117].filter(Boolean).join(" ")}

                                    >
                                      Authorization URL (User Login Page){" "}
                                      <span
                                        className={viewStyles.text118}
                                      >
                                        *
                                      </span>
                                    </label>
                                    <div
                                      className={viewStyles.layout119}
                                    >
                                      <div
                                        className={[styles.protocolPrefix, viewStyles.layout120].filter(Boolean).join(" ")}

                                      >
                                        <span>https://</span>
                                      </div>
                                      <input
                                        type="text"
                                        placeholder="auth.domain.com/oauth/authorize"
                                        value={(
                                          api.oauthAuthorizationUrl || ""
                                        ).replace(/^https?:\/\//, "")}
                                        onChange={(e) =>
                                          updateApiField(
                                            api.id,
                                            "oauthAuthorizationUrl",
                                            "https://" +
                                              e.target.value.replace(
                                                /^https?:\/\//,
                                                "",
                                              ),
                                          )
                                        }
                                        className={[styles.urlInput, viewStyles.text121].filter(Boolean).join(" ")}

                                      />
                                    </div>
                                  </div>
                                )}

                                <div>
                                  <label
                                    className={[styles.fieldLabel, viewStyles.text122].filter(Boolean).join(" ")}

                                  >
                                    Token / Grant URL{" "}
                                    <span className={viewStyles.text123} >
                                      *
                                    </span>
                                  </label>
                                  <div
                                    className={viewStyles.layout124}
                                  >
                                    <div
                                      className={[styles.protocolPrefix, viewStyles.layout125].filter(Boolean).join(" ")}

                                    >
                                      <span>https://</span>
                                    </div>
                                    <input
                                      type="text"
                                      placeholder="auth.domain.com/oauth/token"
                                      value={(api.oauthTokenUrl || "").replace(
                                        /^https?:\/\//,
                                        "",
                                      )}
                                      onChange={(e) =>
                                        updateApiField(
                                          api.id,
                                          "oauthTokenUrl",
                                          "https://" +
                                            e.target.value.replace(
                                              /^https?:\/\//,
                                              "",
                                            ),
                                        )
                                      }
                                      className={[styles.urlInput, viewStyles.text126].filter(Boolean).join(" ")}

                                    />
                                  </div>
                                </div>

                                <div className={styles.authInputGrid}>
                                  <div>
                                    <label
                                      className={[styles.fieldLabel, viewStyles.text127].filter(Boolean).join(" ")}

                                    >
                                      Client ID{" "}
                                      <span
                                        className={viewStyles.text128}
                                      >
                                        *
                                      </span>
                                    </label>
                                    <input
                                      type="text"
                                      placeholder="Enter Client ID"
                                      value={api.oauthClientId || ""}
                                      onChange={(e) =>
                                        updateApiField(
                                          api.id,
                                          "oauthClientId",
                                          e.target.value,
                                        )
                                      }
                                      className={[styles.urlInput, viewStyles.text129].filter(Boolean).join(" ")}

                                    />
                                  </div>
                                  <div>
                                    <label
                                      className={[styles.fieldLabel, viewStyles.text130].filter(Boolean).join(" ")}

                                    >
                                      Client Secret{" "}
                                      <span
                                        className={viewStyles.text131}
                                      >
                                        *
                                      </span>
                                    </label>
                                    <input
                                      type="password"
                                      placeholder="Enter Client Secret"
                                      value={api.apiCredentials || ""}
                                      onChange={(e) =>
                                        updateApiField(
                                          api.id,
                                          "apiCredentials",
                                          e.target.value,
                                        )
                                      }
                                      className={[styles.urlInput, viewStyles.text132].filter(Boolean).join(" ")}

                                    />
                                  </div>
                                </div>
                              </div>
                            )}

                            <div
                              className={[styles.securityNotice, viewStyles.text133].filter(Boolean).join(" ")}

                            >
                              <ShieldLockIcon
                                size={14}
                                color={colors.IconColor}
                              />
                              <span>
                                Credentials are encrypted at rest and injected
                                by our server-side MCP bridge. They are never
                                exposed to client browsers or AI prompts.
                              </span>
                            </div>
                          </div>
                        )}

                        {activeTab === "body" &&
                          (api.bodyMode === "multipart" || api.apiMethod === "POST" ||
                          api.apiMethod === "PUT" ||
                          api.apiMethod === "PATCH" ? (
                            <PostmanTableEditor
                              api={api}
                              field="apiRequestBody"
                              title="Request Body"
                              description="Choose Raw (JSON) or Form data for this POST, PUT or PATCH endpoint."
                              showDynamicToggle={true}
                              colors={colors}
                              updateApiField={updateApiField}
                              stepOneData={stepOneData}
                            />
                          ) : (
                            <div
                              className={viewStyles.text134}
                            >
                              GET and DELETE endpoints do not take request
                              bodies. Use the <strong>Upload Sample</strong>{" "}
                              button above to supply expected response JSON.
                            </div>
                          ))}
                      </div>
                    </div>

                    {/* Right Column (5 Cols): Response Visualizer & AI Schema Analyzer */}
                    <div className={styles.responseCol}>
                      {api.bodyMode === "multipart" ? <MultipartApiTest api={api} companyId={companyId} /> : <>
                      <div
                        className={[styles.responseHeader, viewStyles.element135].filter(Boolean).join(" ")}

                      >
                        <span
                          className={[styles.responseTitle, viewStyles.text136].filter(Boolean).join(" ")}

                        >
                          Response & AI Schema
                        </span>
                        <div className={viewStyles.layout137} >
                          {api.isTested ||
                          api.isAnalyzed ||
                          apiTestStates[api.id]?.status === "success" ? (
                            <span
                              className={[styles.statusBadge, viewStyles.text138].filter(Boolean).join(" ")}

                            >
                              <CheckIcon
                                size={11}
                                color={colors.SuccessBadgeText}
                              />
                              <span>200 OK — AI Schema Ready</span>
                            </span>
                          ) : apiTestStates[api.id]?.status === "error" ? (
                            <span
                              className={[styles.statusBadge, viewStyles.text139].filter(Boolean).join(" ")}

                            >
                              <XMarkIcon
                                size={11}
                                color={colors.ErrorBadgeText}
                              />
                              <span>Connection Error</span>
                            </span>
                          ) : (
                            <span
                              className={[styles.statusBadge, viewStyles.text140].filter(Boolean).join(" ")}

                            >
                              Not Tested Yet
                            </span>
                          )}
                        </div>
                      </div>

                      <div
                        className={[
                          styles.terminalWindow,
                          viewStyles.surface141,
                          api.isTested || api.isAnalyzed || apiTestStates[api.id]?.status === "success"
                            ? viewStyles.terminalSuccess
                            : apiTestStates[api.id]?.status === "error"
                              ? viewStyles.terminalError
                              : viewStyles.terminalIdle,
                        ].join(" ")}
                      >
                        {/* Terminal window header */}
                        <div
                          className={[styles.terminalBar, viewStyles.text142].filter(Boolean).join(" ")}

                        >
                          <div className={styles.terminalDots}>
                            <span className={styles.dotRed} />
                            <span className={styles.dotYellow} />
                            <span className={styles.dotGreen} />
                            <span className={styles.terminalTitleText}>
                              {apiTestStates[api.id] ||
                              api.isTested ||
                              api.isAnalyzed
                                ? "test-output.json"
                                : "sample-response.json"}
                            </span>
                          </div>
                          <div
                            className={viewStyles.layout143}
                          >
                            {(apiTestStates[api.id]?.logs ||
                              apiTestStates[api.id]?.status === "error") && (
                              <button
                                type="button"
                                onClick={() => clearApiTestLogs(api.id)}
                                title="Clear output and reset error status"
                                className={`${styles.terminalActionBtn} ${styles.terminalActionBtnDanger}`}
                              >
                                <XMarkIcon size={12} />
                                <span>Clear</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleTestApi(api)}
                              disabled={apiTestStates[api.id]?.status === "loading"}
                              title="Re-test this API connection"
                              className={styles.terminalActionBtn}
                            >
                              <span
                                className={[viewStyles.layout146, (apiTestStates[api.id]?.status === "loading" ? viewStyles.element144 : viewStyles.element145)].filter(Boolean).join(" ")}
                              >
                                <RefreshIcon size={12} />
                              </span>
                              <span>
                                {apiTestStates[api.id]?.status === "loading"
                                  ? "Testing..."
                                  : "Re-test"}
                              </span>
                            </button>
                          </div>
                        </div>

                        {/* Terminal body */}
                        <div className={styles.terminalBody}>
                          {apiTestStates[api.id]?.status === "error" &&
                            !api.isTested &&
                            !api.isAnalyzed && (
                              <div
                                className={viewStyles.layout147}
                              >
                                <span className={viewStyles.element148} >
                                  Test / Connection Issue
                                </span>
                                <button
                                  type="button"
                                  onClick={() => clearApiTestLogs(api.id)}
                                  className={viewStyles.button149}
                                >
                                  Dismiss
                                </button>
                              </div>
                            )}
                          {apiTestStates[api.id]?.logs ? (
                            <pre
                              className={[styles.logPre, (apiTestStates[api.id]?.status === "error" &&
                                  !api.isTested &&
                                  !api.isAnalyzed ? viewStyles.text150 : viewStyles.text151)].filter(Boolean).join(" ")}

                            >
                              {apiTestStates[api.id].logs}
                            </pre>
                          ) : api.isTested ||
                            api.isAnalyzed ||
                            api.sampleResponse ||
                            (api as any).sampleresponse ? (
                            <pre
                              className={[styles.logPre, viewStyles.text152].filter(Boolean).join(" ")}

                            >
                              {`[${new Date().toLocaleTimeString()}] Schema Verified & Analyzed `}
                              <CheckIcon size={12} color="currentColor" className={viewStyles.inlineIcon} />
                              {`\nSample Response Body:\n${api.sampleResponse || (api as any).sampleresponse || "{}"}`}
                            </pre>
                          ) : (
                            <div className={styles.emptyTerminal}>
                              <div className={styles.emptyIconBg}>
                                <ServerIcon
                                  size={20}
                                  color={colors.BrandIndigo}
                                />
                              </div>
                              <div
                                className={[styles.emptyTitle, viewStyles.text153].filter(Boolean).join(" ")}

                              >
                                Hit 'Upload Sample' to inspect response
                              </div>
                              <p
                                className={[styles.emptyDesc, viewStyles.paragraph154].filter(Boolean).join(" ")}

                              >
                                When you upload a sample response, our AI
                                automatically analyzes the response schema to
                                configure dynamic widgets and filters.
                              </p>
                            </div>
                          )}
                        </div>
                      </div>
                      </>}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* Add Another API & Secondary Import Buttons */}
        <div className={styles.addApiBtnGroup}>
          <button
            type="button"
            onClick={handleAddApi}
            className={`${styles.btnAddApi} ${styles.btnAddApiFlex}`}
          >
            <div className={styles.addIconBg}>
              <Plus size={14} color={colors.BrandIndigo} />
            </div>
            <span className={styles.addApiText}>
              {apisList.length > 0
                ? "Add Another API Endpoint"
                : "Add API Endpoint"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsImportModalOpen(true)}
            className={[styles.btnSecondaryImport, viewStyles.button155].filter(Boolean).join(" ")}

          >
            <div className={styles.secondaryImportIconBg}>
              <UploadIcon size={14} color={colors.BrandIndigo} />
            </div>
            <span
              className={[styles.addApiText, viewStyles.text156].filter(Boolean).join(" ")}

            >
              Import OpenAPI / Postman
            </span>
          </button>

          <button
            type="button"
            onClick={autoGenerateAllMockSamples}
            className={[styles.btnSecondaryImport, viewStyles.button157].filter(Boolean).join(" ")}
            title="Auto-fill sample responses for Raw (JSON) APIs"

          >
            <div className={styles.secondaryImportIconBg}>
              <SparklesIcon size={14} color={colors.BrandIndigo} />
            </div>
            <span
              className={[styles.addApiText, viewStyles.text158].filter(Boolean).join(" ")}

            >
              Auto-Fill All Samples{" "}
              <BoltIcon size={14} color="currentColor" className={viewStyles.inlineIcon} />
            </span>
          </button>
        </div>

        {/* Footer Action Bar */}
        <div className={styles.footerActionBar}>
          <button
            type="button"
            onClick={triggerExitModal}
            className={styles.backBtn}
          >
            <LeftArrowIcon size={14} color={colors.IconColor} /> Save & Exit
          </button>

          <div className={styles.stepIndicatorGroup}>
            <span
              className={[styles.stepText, viewStyles.text159].filter(Boolean).join(" ")}

            >
              Onboarding Step 1 of 2
            </span>
            <button
              onClick={handleStepTwoSubmitWithValidation}
              className={[styles.btn, viewStyles.button168, (isStepTwoPending ||
                  !allApisTestedSuccessfully ||
                  anyApiHasError ? viewStyles.button160 : viewStyles.button161), (isStepTwoPending ||
                  !allApisTestedSuccessfully ||
                  anyApiHasError ? viewStyles.button162 : viewStyles.button163), (isStepTwoPending ||
                  !allApisTestedSuccessfully ||
                  anyApiHasError ? viewStyles.button164 : viewStyles.button165), (isStepTwoPending ||
                  !allApisTestedSuccessfully ||
                  anyApiHasError ? viewStyles.button166 : viewStyles.button167)].filter(Boolean).join(" ")}

              disabled={
                isStepTwoPending || !allApisTestedSuccessfully || anyApiHasError
              }
            >
              {getButtonText()}
            </button>
          </div>
        </div>
      </div>

      {/* Upload Sample Response Modal Dialog */}
      {uploadingSampleApiId && (
        <div
          className={styles.uploadModalBackdrop}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setUploadingSampleApiId(null);
            }
          }}
        >
          <div
            ref={uploadDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="sample-upload-title"
            aria-describedby="sample-upload-description"
            className={styles.uploadModalCard}
          >
            <button
              ref={uploadCloseRef}
              type="button"
              onClick={() => setUploadingSampleApiId(null)}
              className={styles.uploadModalClose}
              aria-label="Close sample response dialog"
            >
              <XMarkIcon size={18} color="currentColor" />
            </button>

            <h3 id="sample-upload-title" className={styles.uploadModalTitle}>
              Upload / Paste Sample Response
            </h3>
            <p
              id="sample-upload-description"
              className={styles.uploadModalDescription}
            >
              Upload a <code>.json</code> file from your device or paste an
              expected sample JSON response. {apisList.some((api) => api.id === uploadingSampleApiId && api.bodyMode === "multipart")
                  ? "This saves an example response. It does not upload an attachment or test the endpoint."
                  : "The sample can be analyzed without making a live request."}
            </p>

            {/* File Upload / Drag & Drop Dropzone */}
            <div
              className={styles.uploadDropzone}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files[0];
                if (file) {
                  const reader = new FileReader();
                  reader.onload = (event) => {
                    const content = event.target?.result as string;
                    if (content) {
                      setSampleInputText(content);
                      showToast(`Loaded ${file.name} successfully!`, "success");
                    }
                  };
                  reader.readAsText(file);
                }
              }}
            >
              <input
                type="file"
                id="json-file-input"
                accept=".json,application/json,text/plain"
                className={styles.visuallyHiddenFileInput}
                aria-describedby="sample-upload-file-hint"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    const reader = new FileReader();
                    reader.onload = (event) => {
                      const content = event.target?.result as string;
                      if (content) {
                        setSampleInputText(content);
                        showToast(
                          `Loaded ${file.name} successfully!`,
                          "success",
                        );
                      }
                    };
                    reader.readAsText(file);
                  }
                }}
              />
              <label
                htmlFor="json-file-input"
                className={styles.uploadFileLabel}
              >
                <UploadIcon size={22} color="currentColor" />
                <span className={styles.uploadFileTitle}>
                  Upload .json File from Device or Drag & Drop Here
                </span>
                <span
                  id="sample-upload-file-hint"
                  className={styles.uploadFileHint}
                >
                  Supports JSON files up to 5MB
                </span>
              </label>
            </div>

            <label htmlFor="sample-response-json" className={styles.visuallyHiddenFileInput}>
              Sample response JSON
            </label>
            <textarea
              id="sample-response-json"
              rows={8}
              placeholder='{\n  "success": true,\n  "data": {\n    "id": "123",\n    "name": "Sample Output"\n  }\n}'
              value={sampleInputText}
              onChange={(e) => setSampleInputText(e.target.value)}
              className={styles.uploadTextarea}
            />

            <div className={styles.uploadModalActions}>
              <button
                type="button"
                onClick={() => {
                  const curApi = apisList.find(
                    (a) => a.id === uploadingSampleApiId,
                  );
                  if (curApi) {
                    const idx = apisList.findIndex(
                      (a) => a.id === uploadingSampleApiId,
                    );
                    setSampleInputText(generateMockForApi(curApi, idx));
                    showToast("Filled realistic mock response template!", "info");
                  }
                }}
                className={`${styles.uploadModalButton} ${styles.uploadModalAutofill}`}
              >
                <SparklesIcon size={13} color="currentColor" />
                <span>Auto-Fill Mock JSON</span>
              </button>
              <button
                type="button"
                onClick={() => setUploadingSampleApiId(null)}
                className={styles.uploadModalButton}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const text =
                    typeof sampleInputText === "string"
                      ? sampleInputText.trim()
                      : String(sampleInputText || "").trim();
                  if (!text) {
                    showToast(
                      "Please paste or enter a sample JSON response.",
                      "warning",
                    );
                    return;
                  }
                  handleSaveSampleResponse(uploadingSampleApiId, text);
                  setUploadingSampleApiId(null);
                }}
                className={`${styles.uploadModalButton} ${styles.uploadModalSave}`}
              >
                {apisList.some((api) => api.id === uploadingSampleApiId && api.bodyMode === "multipart") ? "Save response sample" : "Save & Analyze Sample"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OpenAPI / Postman Importer Modal */}
      <ApiImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onImport={(apis, mode) => {
          const collapsedMap: Record<string, boolean> = {};
          apis.forEach((a) => {
            collapsedMap[a.id] = true;
          });
          setCollapsedApiIds(collapsedMap);
          importApisBatch(apis, mode);
          showToast(
            "APIs imported successfully! Please review your endpoints.",
            "info",
          );
        }}
      />
    </motion.div>
  );
};

export default OnboardingStep1;
