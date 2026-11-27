import viewStyles from "../../../../styles/Step2.presentation.module.css";
import React, { FC, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { motion } from "motion/react";
import { useThemeStore } from "../../../../hooks";
import {
  useSignupStore,
  parseJsonToRows,
  generateMockForApi,
} from "../../../../infrastructure/store/signupStore";
import { stepTwoSchema } from "../../../../infrastructure/validation/signupSchemas";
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
} from "../../../../assets/icons";
import { showToast } from "../../../../utils/toast";
import styles from "../../../../styles/signup.module.css";
import { PostmanTableEditor } from "../../../components/auth/PostmanTableEditor";
import { ApiImportModal } from "../../../components/auth/ApiImportModal";
import { MultipartApiTest } from "../../../components/api/MultipartApiTest";

const SignupStep2: FC = () => {
  const navigate = useNavigate();
  const { colors } = useThemeStore();
  const {
    companyId,
    apisList,
    updateApiField,
    handleAddApi,
    handleDeleteApi,
    apiTestStates,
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

  React.useEffect(() => {
    if (!companyId) {
      navigate({ to: "/signup/company", replace: true });
    }
  }, [companyId, navigate]);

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
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                Onboarding Step 1 of 2
              </span>
            </div>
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

          <button
            type="button"
            onClick={() => setIsImportModalOpen(true)}
            className={[styles.step2HeaderImportBtn, viewStyles.button4].filter(Boolean).join(" ")}

          >
            <SparklesIcon size={15} color={colors.TextOverlay} />
            <span>1-Click Import (Swagger / Postman)</span>
          </button>
        </div>

        {apisList.map((api, index) => {
          const activeTab = getActiveTab(api.id);
          const isCollapsed = Boolean(collapsedApiIds[api.id]);

          return (
            <div
              key={api.id}
              className={[styles.apiBlock, viewStyles.surface5].filter(Boolean).join(" ")}

            >
              {/* Top Block Header */}
              <div
                className={[styles.apiBlockHeader, viewStyles.element8, (isCollapsed ? viewStyles.element6 : viewStyles.element7)].filter(Boolean).join(" ")}

                onClick={() => toggleCollapse(api.id)}
              >
                <div
                  className={viewStyles.layout9}
                >
                  <span className={viewStyles.layout10} >
                    <DatabaseIcon size={16} color={colors.IconColor} />
                  </span>
                  <span
                    className={[styles.apiBlockTitle, viewStyles.text11].filter(Boolean).join(" ")}

                  >
                    API Connection #{index + 1}
                  </span>
                  <span
                    className={viewStyles.element12}
                    data-method={api.apiMethod || "GET"}
                  >
                    {api.apiMethod || "GET"}
                  </span>
                  {api.apiName && (
                    <span
                      className={viewStyles.text13}
                    >
                      {api.apiName}
                    </span>
                  )}
                  {api.apiEndpoint && (
                    <span
                      className={viewStyles.text14}
                    >
                      {api.apiEndpoint}
                    </span>
                  )}
                </div>

                <div
                  className={viewStyles.layout15}
                >
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleCollapse(api.id);
                    }}
                    className={viewStyles.button16}
                  >
                    <span>{isCollapsed ? "Expand" : "Collapse"}</span>
                    <span
                      className={[viewStyles.layout19, (isCollapsed ? viewStyles.element17 : viewStyles.element18)].filter(Boolean).join(" ")}
                    >
                      <ChevronDownIcon size={14} color={colors.IconColor} />
                    </span>
                  </button>

                  {apisList.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteApi(api.id);
                      }}
                      className={styles.deleteBtn}
                    >
                      <TrashIcon size={13} color="currentColor" />
                      <span>Delete API</span>
                    </button>
                  )}
                </div>
              </div>

              {!isCollapsed && (
                <div className={styles.apiBlockBody}>
                  {/* Section 1: API Name */}
                  <div>
                    <label
                      className={[styles.fieldLabel, viewStyles.text20].filter(Boolean).join(" ")}

                    >
                      API Name{" "}
                      <span className={viewStyles.text21} >*</span>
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
                        className={[styles.inputWithIcon, viewStyles.text22].filter(Boolean).join(" ")}

                      />
                    </div>
                  </div>

                  {/* Section 2: HTTP Method & Postman Endpoint URL Bar */}
                  <div
                    className={viewStyles.layout23}
                  >
                    <div className={styles.endpointHeader}>
                      <label
                        className={[styles.fieldLabel, viewStyles.text24].filter(Boolean).join(" ")}

                      >
                        HTTP Method & Endpoint{" "}
                        <span className={viewStyles.text25} >*</span>
                      </label>
                    </div>

                    {/* Postman URL Request Bar */}
                    <div
                      className={[styles.requestBar, viewStyles.surface26].filter(Boolean).join(" ")}

                    >
                      {/* Method Selector Badge */}
                      <div
                        className={[styles.methodSelectWrapper, viewStyles.element27].filter(Boolean).join(" ")}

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
                          className={[styles.methodSelect, viewStyles.text28].filter(Boolean).join(" ")}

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
                        className={[styles.protocolPrefix, viewStyles.text29].filter(Boolean).join(" ")}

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
                          className={[styles.urlInput, viewStyles.text30].filter(Boolean).join(" ")}

                        />
                      </div>

                      {/* Upload Sample Response Button */}
                      <div
                        className={[styles.testBtnWrapper, viewStyles.element31].filter(Boolean).join(" ")}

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
                            } else if (rawSample && typeof rawSample === "object") {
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
                          className={[styles.testBtn, viewStyles.button38, (api.isTested ||
                              api.isAnalyzed ||
                              apiTestStates[api.id]?.status === "success" ? viewStyles.button32 : viewStyles.button33), (api.isTested ||
                              api.isAnalyzed ||
                              apiTestStates[api.id]?.status === "success" ? viewStyles.button34 : viewStyles.button35), (api.isTested || api.isAnalyzed ? viewStyles.button36 : viewStyles.button37)].filter(Boolean).join(" ")}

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
                      className={[styles.fieldLabel, viewStyles.layout39].filter(Boolean).join(" ")}

                    >
                      Target Audience
                    </label>
                    <div className={viewStyles.layout40} >
                      {(["customer", "admin"] as const).map((aud) => (
                        <button
                          key={aud}
                          type="button"
                          onClick={() =>
                            updateApiField(api.id, "audience", aud)
                          }
                          className={[viewStyles.button45, ((api.audience || "customer") === aud ? viewStyles.button41 : viewStyles.button42), ((api.audience || "customer") === aud ? viewStyles.button43 : viewStyles.button44)].filter(Boolean).join(" ")}
                        >
                          {aud}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Section 2.5: Checkout API Toggle, Audience Selector & Redirect URLs (Only visible for POST method) */}
                  {api.apiMethod === "POST" && (
                    <div
                      className={viewStyles.layout46}
                    >
                      <div
                        className={viewStyles.layout47}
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
                          className={viewStyles.element48}
                        />
                        <label
                          htmlFor={`checkout-toggle-${api.id}`}
                          className={[styles.fieldLabel, viewStyles.text49].filter(Boolean).join(" ")}

                        >
                          Is this a Checkout / Order Creation API?
                        </label>
                      </div>

                      {api.isCheckoutApi && (
                        <div
                          className={viewStyles.layout50}
                        >
                          {/* Official Web Checkout URL */}
                          {((stepOneData.targetPlatform || "web") === "web" ||
                            (stepOneData.targetPlatform || "web") ===
                              "both") && (
                            <div>
                              <label
                                className={[styles.fieldLabel, viewStyles.text51].filter(Boolean).join(" ")}

                              >
                                Official Web Checkout Redirect URL (Optional)
                              </label>
                              <input
                                type="text"
                                placeholder="e.g. https://cardetailerzzexpress.com/order/checkout"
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
                                className={[styles.urlInput, viewStyles.text52].filter(Boolean).join(" ")}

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
                                className={[styles.fieldLabel, viewStyles.text53].filter(Boolean).join(" ")}

                              >
                                Mobile App Deep Link Scheme (Optional)
                              </label>
                              <input
                                type="text"
                                placeholder="e.g. cardetailerzz://checkout"
                                value={api.mobileDeepLink || ""}
                                onChange={(e) =>
                                  updateApiField(
                                    api.id,
                                    "mobileDeepLink",
                                    e.target.value,
                                  )
                                }
                                className={[styles.urlInput, viewStyles.text54].filter(Boolean).join(" ")}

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
                          className={[styles.realtimeCheckbox, viewStyles.element55].filter(Boolean).join(" ")}

                        />
                        <label
                          htmlFor={`realtime-toggle-${api.id}`}
                          className={[styles.realtimeLabel, viewStyles.text56].filter(Boolean).join(" ")}

                        >
                          <BoltIcon size={14} color="currentColor" className={viewStyles.inlineIcon} />{" "}
                          Does this API provide Live / Real-Time updates
                          (WebSocket or SSE)?
                        </label>
                      </div>

                      {api.isRealtimeApi && (
                        <div
                          className={[styles.realtimeInputContainer, viewStyles.element57].filter(Boolean).join(" ")}

                        >
                          <div>
                            <label
                              className={[styles.fieldLabel, viewStyles.text58].filter(Boolean).join(" ")}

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
                              className={[styles.realtimeStreamInput, viewStyles.text59].filter(Boolean).join(" ")}

                            />
                            <span
                              className={[styles.realtimeHelpText, viewStyles.text60].filter(Boolean).join(" ")}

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
                        className={[styles.tabBar, viewStyles.element61].filter(Boolean).join(" ")}

                      >
                        <button
                          type="button"
                          onClick={() => setActiveTabForApi(api.id, "params")}
                          className={[`${styles.tabBtn} ${
                            activeTab === "params" ? styles.tabActive : ""
                          }`, (activeTab === "params" ? viewStyles.button62 : viewStyles.button63), (activeTab === "params" ? viewStyles.button64 : viewStyles.button65)].filter(Boolean).join(" ")}

                        >
                          <span>Params</span>
                          <span
                            className={[styles.tabBadge, viewStyles.text66].filter(Boolean).join(" ")}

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
                          }`, (activeTab === "auth" ? viewStyles.button67 : viewStyles.button68), (activeTab === "auth" ? viewStyles.button69 : viewStyles.button70)].filter(Boolean).join(" ")}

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
                          }`, (activeTab === "headers" ? viewStyles.button71 : viewStyles.button72), (activeTab === "headers" ? viewStyles.button73 : viewStyles.button74)].filter(Boolean).join(" ")}

                        >
                          <span>Headers</span>
                          <span
                            className={[styles.tabBadge, viewStyles.text75].filter(Boolean).join(" ")}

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
                          }`, (activeTab === "body" ? viewStyles.button76 : viewStyles.button77), (api.apiMethod === "GET" ||
                              api.apiMethod === "DELETE" ? viewStyles.button78 : viewStyles.button79), (api.apiMethod === "GET" ||
                              api.apiMethod === "DELETE" ? viewStyles.button80 : viewStyles.button81), (api.apiMethod !== "GET" && api.apiMethod !== "DELETE" && activeTab === "body" ? viewStyles.bodyTabActive : viewStyles.bodyTabMuted)].filter(Boolean).join(" ")}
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
                          className={[viewStyles.button84, (showHelpGuide[api.id] ? viewStyles.button82 : viewStyles.button83)].filter(Boolean).join(" ")}
                          title="Toggle tab guide"
                        >
                          <HelpIcon size={14} color={colors.BrandIndigo} />
                          <span>Help</span>
                        </button>
                      </div>

                      {showHelpGuide[api.id] && (
                        <div
                          className={viewStyles.layout85}
                        >
                          <span className={viewStyles.element86} >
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
                              className={viewStyles.paragraph87}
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
                          className={viewStyles.text88}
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
                      <div className={viewStyles.element89} >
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
                            className={[styles.authContainer, viewStyles.surface90].filter(Boolean).join(" ")}

                          >
                            <div>
                              <label
                                className={[styles.fieldLabel, viewStyles.text91].filter(Boolean).join(" ")}

                              >
                                Authentication Type{" "}
                                <span className={viewStyles.text92} >
                                  *
                                </span>
                              </label>
                              <div className={styles.authGrid}>
                                {[
                                  "No Auth",
                                  "API Key",
                                  "Bearer Token",
                                  "OAuth 2.0",
                                ].map((authOption) => (
                                  <button
                                    key={authOption}
                                    type="button"
                                    onClick={() =>
                                      updateApiField(
                                        api.id,
                                        "apiAuthType",
                                        authOption,
                                      )
                                    }
                                    className={[styles.authTypeBtn, (api.apiAuthType === authOption ? viewStyles.button93 : viewStyles.button94), (api.apiAuthType === authOption ? viewStyles.button95 : viewStyles.button96), (api.apiAuthType === authOption ? viewStyles.button97 : viewStyles.button98)].filter(Boolean).join(" ")}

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
                                className={[styles.noAuthBanner, viewStyles.text99].filter(Boolean).join(" ")}

                              >
                                <div
                                  className={viewStyles.text100}
                                >
                                  No Authentication Required
                                </div>
                                <p
                                  className={viewStyles.paragraph101}
                                >
                                  This endpoint is public and does not require
                                  credentials, bearer tokens, or API keys.
                                </p>
                              </div>
                            )}

                            {api.apiAuthType === "Bearer Token" && (
                              <div
                                className={viewStyles.layout102}
                              >
                                <div>
                                  <label
                                    className={[styles.fieldLabel, viewStyles.text103].filter(Boolean).join(" ")}

                                  >
                                    Bearer Token{" "}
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
                                      placeholder="e.g. eyJhbGciOiJIUzI1NiIsIn..."
                                      value={api.apiCredentials || ""}
                                      onChange={(e) =>
                                        updateApiField(
                                          api.id,
                                          "apiCredentials",
                                          e.target.value,
                                        )
                                      }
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
                            )}

                            {api.apiAuthType === "API Key" && (
                              <div className={styles.authInputGrid}>
                                <div>
                                  <label
                                    className={[styles.fieldLabel, viewStyles.text106].filter(Boolean).join(" ")}

                                  >
                                    Header Name{" "}
                                    <span className={viewStyles.text107} >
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
                                      value={api.apiAuthHeader || ""}
                                      onChange={(e) =>
                                        updateApiField(
                                          api.id,
                                          "apiAuthHeader",
                                          e.target.value,
                                        )
                                      }
                                      className={[styles.inputWithIcon, viewStyles.text108].filter(Boolean).join(" ")}

                                    />
                                  </div>
                                </div>
                                <div>
                                  <label
                                    className={[styles.fieldLabel, viewStyles.text109].filter(Boolean).join(" ")}

                                  >
                                    API Key Value{" "}
                                    <span className={viewStyles.text110} >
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
                                      value={api.apiCredentials || ""}
                                      onChange={(e) =>
                                        updateApiField(
                                          api.id,
                                          "apiCredentials",
                                          e.target.value,
                                        )
                                      }
                                      className={[styles.inputWithIcon, viewStyles.text111].filter(Boolean).join(" ")}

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
                                className={viewStyles.layout112}
                              >
                                <div
                                  className={viewStyles.layout113}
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
                                    className={viewStyles.element114}
                                  />
                                  <label
                                    htmlFor={`user-oauth-toggle-${api.id}`}
                                    className={[styles.fieldLabel, viewStyles.text115].filter(Boolean).join(" ")}

                                  >
                                    Requires End-User Authorization (User OAuth
                                    2.0 PKCE)
                                  </label>
                                </div>

                                {Boolean(api.isUserOAuth) && (
                                  <div>
                                    <label
                                      className={[styles.fieldLabel, viewStyles.text116].filter(Boolean).join(" ")}

                                    >
                                      Authorization URL (User Login Page){" "}
                                      <span
                                        className={viewStyles.text117}
                                      >
                                        *
                                      </span>
                                    </label>
                                    <div
                                      className={viewStyles.layout118}
                                    >
                                      <div
                                        className={[styles.protocolPrefix, viewStyles.layout119].filter(Boolean).join(" ")}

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
                                        className={[styles.urlInput, viewStyles.text120].filter(Boolean).join(" ")}

                                      />
                                    </div>
                                  </div>
                                )}

                                <div>
                                  <label
                                    className={[styles.fieldLabel, viewStyles.text121].filter(Boolean).join(" ")}

                                  >
                                    Token / Grant URL{" "}
                                    <span className={viewStyles.text122} >
                                      *
                                    </span>
                                  </label>
                                  <div
                                    className={viewStyles.layout123}
                                  >
                                    <div
                                      className={[styles.protocolPrefix, viewStyles.layout124].filter(Boolean).join(" ")}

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
                                      className={[styles.urlInput, viewStyles.text125].filter(Boolean).join(" ")}

                                    />
                                  </div>
                                </div>

                                <div className={styles.authInputGrid}>
                                  <div>
                                    <label
                                      className={[styles.fieldLabel, viewStyles.text126].filter(Boolean).join(" ")}

                                    >
                                      Client ID{" "}
                                      <span
                                        className={viewStyles.text127}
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
                                      className={[styles.urlInput, viewStyles.text128].filter(Boolean).join(" ")}

                                    />
                                  </div>
                                  <div>
                                    <label
                                      className={[styles.fieldLabel, viewStyles.text129].filter(Boolean).join(" ")}

                                    >
                                      Client Secret{" "}
                                      <span
                                        className={viewStyles.text130}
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
                                      className={[styles.urlInput, viewStyles.text131].filter(Boolean).join(" ")}

                                    />
                                  </div>
                                </div>
                              </div>
                            )}

                            <div
                              className={[styles.securityNotice, viewStyles.text132].filter(Boolean).join(" ")}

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
                              className={viewStyles.text133}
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
                        className={[styles.responseHeader, viewStyles.element134].filter(Boolean).join(" ")}

                      >
                        <span
                          className={[styles.responseTitle, viewStyles.text135].filter(Boolean).join(" ")}

                        >
                          Response & AI Schema
                        </span>
                        <div className={viewStyles.layout136} >
                          {api.isTested ||
                          api.isAnalyzed ||
                          apiTestStates[api.id]?.status === "success" ? (
                            <span
                              className={[styles.statusBadge, viewStyles.text137].filter(Boolean).join(" ")}

                            >
                              <CheckIcon
                                size={11}
                                color={colors.SuccessBadgeText}
                              />
                              <span>200 OK — AI Schema Ready</span>
                            </span>
                          ) : apiTestStates[api.id]?.status === "error" ? (
                            <span
                              className={[styles.statusBadge, viewStyles.text138].filter(Boolean).join(" ")}

                            >
                              <XMarkIcon
                                size={11}
                                color={colors.ErrorBadgeText}
                              />
                              <span>Connection Error</span>
                            </span>
                          ) : (
                            <span
                              className={[styles.statusBadge, viewStyles.text139].filter(Boolean).join(" ")}

                            >
                              Not Tested Yet
                            </span>
                          )}
                        </div>
                      </div>

                      <div
                        className={[
                          styles.terminalWindow,
                          viewStyles.surface140,
                          api.isTested || api.isAnalyzed || apiTestStates[api.id]?.status === "success"
                            ? viewStyles.terminalSuccess
                            : apiTestStates[api.id]?.status === "error"
                              ? viewStyles.terminalError
                              : viewStyles.terminalIdle,
                        ].join(" ")}
                      >
                        {/* Terminal window header */}
                        <div
                          className={[styles.terminalBar, viewStyles.text141].filter(Boolean).join(" ")}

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
                            className={viewStyles.layout142}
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
                                className={[viewStyles.layout145, (apiTestStates[api.id]?.status === "loading" ? viewStyles.element143 : viewStyles.element144)].filter(Boolean).join(" ")}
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
                                className={viewStyles.layout146}
                              >
                                <span className={viewStyles.element147} >
                                  Test / Connection Issue
                                </span>
                                <button
                                  type="button"
                                  onClick={() => clearApiTestLogs(api.id)}
                                  className={viewStyles.button148}
                                >
                                  Dismiss
                                </button>
                              </div>
                            )}
                          {apiTestStates[api.id]?.logs ? (
                            <pre
                              className={[styles.logPre, (apiTestStates[api.id]?.status === "error" &&
                                  !api.isTested &&
                                  !api.isAnalyzed ? viewStyles.text149 : viewStyles.text150)].filter(Boolean).join(" ")}

                            >
                              {apiTestStates[api.id].logs}
                            </pre>
                          ) : api.isTested ||
                            api.isAnalyzed ||
                            api.sampleResponse ||
                            (api as any).sampleresponse ? (
                            <pre
                              className={[styles.logPre, viewStyles.text151].filter(Boolean).join(" ")}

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
                                className={[styles.emptyTitle, viewStyles.text152].filter(Boolean).join(" ")}

                              >
                                Hit 'Upload Sample' to inspect response
                              </div>
                              <p
                                className={[styles.emptyDesc, viewStyles.paragraph153].filter(Boolean).join(" ")}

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
            <span className={styles.addApiText}>Add Another API Endpoint</span>
          </button>

          <button
            type="button"
            onClick={() => setIsImportModalOpen(true)}
            className={[styles.btnSecondaryImport, viewStyles.button154].filter(Boolean).join(" ")}

          >
            <div className={styles.secondaryImportIconBg}>
              <UploadIcon size={14} color={colors.BrandIndigo} />
            </div>
            <span
              className={[styles.addApiText, viewStyles.text155].filter(Boolean).join(" ")}

            >
              Import OpenAPI / Postman
            </span>
          </button>

          <button
            type="button"
            onClick={autoGenerateAllMockSamples}
            className={[styles.btnSecondaryImport, viewStyles.button156].filter(Boolean).join(" ")}
            title="Auto-fill sample responses for Raw (JSON) APIs"

          >
            <div className={styles.secondaryImportIconBg}>
              <SparklesIcon size={14} color={colors.BrandIndigo} />
            </div>
            <span
              className={[styles.addApiText, viewStyles.text157].filter(Boolean).join(" ")}

            >
              Auto-Fill All Samples{" "}
              <BoltIcon size={14} color="currentColor" className={viewStyles.inlineIcon} />
            </span>
          </button>
        </div>

        {/* Footer Action Bar */}
        <div className={styles.footerActionBar}>
          <button
            onClick={() => navigate({ to: "/signup/success" })}
            className={styles.backBtn}
          >
            <LeftArrowIcon size={14} color={colors.IconColor} /> Back to
            Overview
          </button>

          <div className={styles.stepIndicatorGroup}>
            <span
              className={[styles.stepText, viewStyles.text158].filter(Boolean).join(" ")}

            >
              Onboarding Step 1 of 2
            </span>
            <button
              onClick={handleStepTwoSubmitWithValidation}
              className={[styles.btn, viewStyles.button167, (isStepTwoPending ||
                  !allApisTestedSuccessfully ||
                  anyApiHasError ? viewStyles.button159 : viewStyles.button160), (isStepTwoPending ||
                  !allApisTestedSuccessfully ||
                  anyApiHasError ? viewStyles.button161 : viewStyles.button162), (isStepTwoPending ||
                  !allApisTestedSuccessfully ||
                  anyApiHasError ? viewStyles.button163 : viewStyles.button164), (isStepTwoPending ||
                  !allApisTestedSuccessfully ||
                  anyApiHasError ? viewStyles.button165 : viewStyles.button166)].filter(Boolean).join(" ")}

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
          className={viewStyles.layout168}
        >
          <div
            className={viewStyles.text169}
          >
            <button
              onClick={() => setUploadingSampleApiId(null)}
              className={viewStyles.button170}
            >
              <XMarkIcon size={18} color={colors.TextBody} />
            </button>

            <h3
              className={viewStyles.heading171}
            >
              Upload / Paste Sample Response
            </h3>
            <p
              className={viewStyles.paragraph172}
            >
              Upload a <code>.json</code> file from your device or paste an
              expected sample JSON response. {apisList.some((api) => api.id === uploadingSampleApiId && api.bodyMode === "multipart")
                ? "This saves an example response. It does not upload an attachment or test the endpoint."
                : "The sample can be analyzed without making a live request."}
            </p>

            {/* File Upload / Drag & Drop Dropzone */}
            <div
              className={viewStyles.surface173}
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
                accept=".json,text/plain"
                className={viewStyles.layout174}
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
                className={viewStyles.layout175}
              >
                <UploadIcon size={22} color={colors.BrandIndigo} />
                <span
                  className={viewStyles.text176}
                >
                  Upload .json File from Device or Drag & Drop Here
                </span>
                <span className={viewStyles.text177} >
                  Supports JSON files up to 5MB
                </span>
              </label>
            </div>

            <textarea
              rows={8}
              placeholder='{\n  "success": true,\n  "data": {\n    "id": "123",\n    "name": "Sample Output"\n  }\n}'
              value={sampleInputText}
              onChange={(e) => setSampleInputText(e.target.value)}
              className={viewStyles.text178}
            />

            <div
              className={viewStyles.layout179}
            >
              <button
                type="button"
                onClick={() => setUploadingSampleApiId(null)}
                className={viewStyles.button180}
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
                  handleSaveSampleResponse(
                    uploadingSampleApiId,
                    text,
                  );
                  setUploadingSampleApiId(null);
                }}
                className={viewStyles.button181}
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

export default SignupStep2;
