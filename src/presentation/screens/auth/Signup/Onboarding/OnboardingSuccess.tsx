import { useEffect, useRef, useState, type FC } from "react";
import { useNavigate } from "@tanstack/react-router";
import { motion } from "motion/react";
import { useThemeStore } from "../../../../../infrastructure/store/themeStore";
import { useCssVariables } from "../../../../../hooks/useCssVariables";
import { useSignupStore } from "../../../../../infrastructure/store/signupStore";
import { useAuthStore } from "../../../../../infrastructure/store/authStore";
import { runSignupProvisioning } from "../../../../../utils/mcp/runSignupProvisioning";
import { signupApiAnchor } from "../../../../../domain/company/signupApiConfigurationError";
import type { ApiConnection } from "../../../../../interfaces/auth/signup.interface";
import type {
  SignupProvisioningFailure,
  SignupProvisioningStep,
} from "../../../../../interfaces/auth/signupRecovery.interface";
import { SignupApiIssueList } from "../../../../components/auth/SignupApiIssueList";
import { showToast } from "../../../../../utils/toast";
import {
  CheckIcon,
  SpinnerIcon,
  RefreshIcon,
  RocketIcon,
  SparklesIcon,
  LeftArrowIcon,
  ClipboardIcon,
  RightArrowIcon,
  XMarkIcon,
} from "../../../../../assets/icons";
import styles from "../../../../../styles/onboardingsuccess.module.css";
import ui from "../../../../../styles/workspace.module.css";

const setupSteps = [
  {
    title: "Saving API Configuration",
    desc: "Save the API definitions and their authentication settings.",
  },
  {
    title: "Preparing Response Schemas",
    desc: "Analyze saved response samples where needed.",
  },
  {
    title: "Applying Widget Preferences",
    desc: "Save the layout, audience and brand color.",
  },
  {
    title: "Completing Setup",
    desc: "Confirm signup completion before opening the dashboard.",
  },
];

const initialSteps = (): SignupProvisioningStep[] =>
  setupSteps.map((step) => ({ ...step, status: "pending" }));

const OnboardingSuccess: FC = () => {
  const navigate = useNavigate();
  const { colors } = useThemeStore();
  const { companyId, stepOneData, selectedLayout, authStrategy } =
    useSignupStore();
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  // MCP tenant URL: https://{companyname}.softtech-ai-app.onrender.com
  // Prefers the user's registered mcpSlug / subdomain, then falls back to a
  // slugified company name.
  const companySlugSource: string =
    (user as any)?.mcpSlug ||
    stepOneData?.subdomain ||
    stepOneData?.companyName ||
    (user as any)?.name ||
    "";
  const mcpServerUrl = `https://softtech-ai-app.onrender.com/mcp/${
    String(companySlugSource)
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "")
      .replace(/^-+|-+$/g, "") || "company"
  }`;
  const [steps, setSteps] = useState(initialSteps);
  const [processedApis, setProcessedApis] = useState<ApiConnection[] | null>(
    null,
  );
  const [failure, setFailure] = useState<SignupProvisioningFailure | null>(
    null,
  );
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const errorHeading = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(false);
  const isRunning = useRef(false);
  const isLeaving = useRef(false);

  useEffect(() => {
    if (failure) errorHeading.current?.focus();
  }, [failure]);

  const copyField = async (text: string, fieldKey: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(fieldKey);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      showToast("Could not copy the connection URL.", "warning");
    }
  };

  const editApi = (apiIndex?: number) =>
    navigate({
      to: "/signup/onboarding-step1",
      ...(apiIndex !== undefined &&
        useSignupStore.getState().apisList === failure?.apis && {
          hash: signupApiAnchor(apiIndex),
        }),
      replace: true,
    });

  const executePipeline = async () => {
    if (isRunning.current) return;
    isRunning.current = true;
    setFailure(null);
    setSteps(initialSteps());
    try {
      await runSignupProvisioning({
        isMounted: () => mounted.current,
        updateStep: (index, status, detail) =>
          setSteps((previous) =>
            previous.map((step, i) =>
              i === index ? { ...step, status, detail } : step,
            ),
          ),
        onSuccess: setProcessedApis,
        onFailure: setFailure,
      });
    } finally {
      isRunning.current = false;
    }
  };

  useEffect(() => {
    mounted.current = true;
    if (!isLeaving.current && !processedApis && isAuthenticated && user?.id) {
      if (companyId !== user.id)
        navigate({ to: "/signup/onboarding-step1", replace: true });
      else void executePipeline();
    }
    return () => {
      mounted.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, isAuthenticated, user?.id]);

  const launchDashboard = () => {
    isLeaving.current = true;
    useSignupStore.getState().clearSignupProgress();
    navigate({ to: "/onboarding_dashboard", replace: true });
  };

  const totalSteps = steps.length;
  const completedSteps = steps.filter((s) => s.status === "completed").length;
  const progressPercent = Math.round((completedSteps / totalSteps) * 100);
  const progressRef = useCssVariables<HTMLDivElement>({
    "--onboarding-progress": `${progressPercent}%`,
  });

  return (
    <div className={styles.provisioningWrapper} ref={progressRef}>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className={styles.provisioningCard}
      >
        {!processedApis ? (
          <div>
            {/* Header */}
            <div className={styles.headerSection}>
              <div className={styles.badgePill}>
                <SparklesIcon size={14} color={colors.SuccessScreenIconBg} />
                <span>Automated Tenant Provisioning</span>
              </div>
              <h2 className={styles.mainTitle}>
                Setting Up Your AI & MCP Integration
              </h2>
              <p className={styles.subtitle}>
                SoftTech saves your API definitions, prepares response schemas,
                and applies your widget preferences.
              </p>
            </div>

            {/* Overall Progress Bar */}
            <div className={styles.overallProgressContainer}>
              <div className={styles.overallProgressHeader}>
                <span className={styles.overallProgressTitle}>
                  Overall Progress ({completedSteps} of {totalSteps} Steps)
                </span>
                <span className={styles.overallProgressPercent}>
                  {progressPercent}%
                </span>
              </div>
              <div
                className={styles.progressBarTrack}
                role="progressbar"
                aria-label="Setup progress"
                aria-valuenow={progressPercent}
              >
                <div className={styles.progressBarFill} />
                {!failure && (
                  <div className={styles.progressBarIndeterminate} />
                )}
              </div>
            </div>

            {failure && (
              <section
                className={styles.errorCard}
                aria-labelledby="provisioning-error-title"
              >
                <h3
                  id="provisioning-error-title"
                  ref={errorHeading}
                  tabIndex={-1}
                  className={styles.errorTitle}
                >
                  Setup paused
                </h3>
                <p className={styles.errorText} role="alert">
                  {failure.message}
                </p>
                <SignupApiIssueList
                  issues={failure.issues}
                  apis={failure.apis}
                  onSelect={editApi}
                />
                <div className={styles.errorActions}>
                  {failure.apiRelated && !failure.issues.length && (
                    <button
                      type="button"
                      className={ui.button}
                      onClick={() => editApi()}
                    >
                      Review API configuration
                    </button>
                  )}
                  <button
                    type="button"
                    className={ui.button}
                    onClick={() =>
                      navigate({
                        to: "/signup/onboarding-step2",
                        replace: true,
                      })
                    }
                  >
                    <LeftArrowIcon size={16} color="currentColor" /> Back to
                    Step 2
                  </button>
                  <button
                    type="button"
                    className={ui.primary}
                    onClick={() => void executePipeline()}
                  >
                    <RefreshIcon size={16} color="currentColor" /> Retry setup
                  </button>
                </div>
              </section>
            )}

            <div className={styles.stepsList}>
              {steps.map((step, idx) => {
                const isActive = step.status === "active";
                const isCompleted = step.status === "completed";
                const isFailed = step.status === "failed";
                const isPending = step.status === "pending";

                return (
                  <div
                    key={step.title}
                    className={`${styles.stepItem} ${
                      isPending
                        ? styles.stepItemPending
                        : isActive
                          ? styles.stepItemActive
                          : isCompleted
                            ? styles.stepItemCompleted
                            : styles.stepItemFailed
                    }`}
                  >
                    <div
                      className={`${styles.stepIconContainer} ${
                        isPending
                          ? styles.stepIconPending
                          : isActive
                            ? styles.stepIconActive
                            : isCompleted
                              ? styles.stepIconCompleted
                              : styles.stepIconFailed
                      }`}
                    >
                      {isActive ? (
                        <div className={styles.spinAnimation}>
                          <SpinnerIcon size={18} color="currentColor" />
                        </div>
                      ) : isCompleted ? (
                        <CheckIcon size={18} color={colors.TextOverlay} />
                      ) : isFailed ? (
                        <XMarkIcon size={18} color={colors.TextOverlay} />
                      ) : (
                        idx + 1
                      )}
                    </div>

                    <div className={styles.stepContent}>
                      <div className={styles.stepTitleRow}>
                        <h3 className={styles.stepTitle}>{step.title}</h3>
                        <span
                          className={`${styles.stepBadge} ${
                            isCompleted
                              ? styles.stepBadgeCompleted
                              : isActive
                                ? styles.stepBadgeActive
                                : isFailed
                                  ? styles.stepBadgeFailed
                                  : styles.stepBadgePending
                          }`}
                        >
                          {isCompleted
                            ? "Complete"
                            : isActive
                              ? "In Progress"
                              : isFailed
                                ? "Failed"
                                : "Pending"}
                        </span>
                      </div>

                      <p className={styles.stepDesc}>{step.desc}</p>

                      {step.detail && (
                        <p
                          className={
                            isFailed
                              ? styles.stepDetailMsgFailed
                              : isCompleted
                                ? styles.stepDetailMsgCompleted
                                : styles.stepDetailMsgActive
                          }
                        >
                          {step.detail}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* Success View */
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className={styles.successWrapper}
          >
            <div className={styles.successIconContainer}>
              <CheckIcon size={36} color={colors.TextOverlay} />
            </div>

            <h2 className={styles.successTitle}>Setup Complete</h2>
            <p className={styles.successSubtitle}>
              Your API configuration and widget preferences are saved. Continue
              to the dashboard to test your registered tools.
            </p>

            {/* AI Analysis Completion Report Card */}
            <div className={`${styles.urlBox} ${styles.reportCard}`}>
              <div className={styles.urlBoxHeader}>
                <span className={styles.reportCardTitle}>
                  <SparklesIcon size={16} color="currentColor" />
                  <span>Response Schemas</span>
                </span>
                <span className={styles.reportCardBadge}>
                  {
                    processedApis.filter(
                      (api) => api.bodyMode !== "multipart" && api.apiSchema,
                    ).length
                  }{" "}
                  of {processedApis.length} ready
                </span>
              </div>

              <p className={styles.reportCardDesc}>
                This report shows prepared response schemas, not live API or
                ChatGPT verification.
              </p>

              {/* Endpoints List */}
              <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                {processedApis.map((api, idx) => (
                  <div
                    key={api.id || idx}
                    className="flex items-center justify-between text-xs py-2 px-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800"
                  >
                    <div className="flex items-center gap-2.5 truncate flex-1 min-w-0 pr-2">
                      <span
                        className={
                          api.apiMethod === "POST"
                            ? styles.methodBadgePost
                            : api.apiMethod === "PUT"
                              ? styles.methodBadgePut
                              : api.apiMethod === "DELETE"
                                ? styles.methodBadgeDelete
                                : styles.methodBadgeGet
                        }
                      >
                        {api.apiMethod || "GET"}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-white truncate">
                        {api.apiName || "API Endpoint"}
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 truncate hidden sm:inline">
                        {api.apiEndpoint}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span
                        className={
                          api.audience === "admin"
                            ? styles.audienceAdmin
                            : styles.audienceCustomer
                        }
                      >
                        {api.audience || "customer"}
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                        <CheckIcon size={12} color="currentColor" />
                        <span>
                          {api.bodyMode === "multipart"
                            ? "Form data"
                            : api.apiSchema
                              ? "Schema ready"
                              : "No response schema"}
                        </span>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Live SSE Endpoint URL Box */}
            <div className={styles.urlBox}>
              <div className={styles.urlBoxHeader}>
                <span className={styles.urlBoxHeaderTitle}>
                  Your Dedicated MCP Server SSE Endpoint
                </span>
                <span className={styles.urlBoxHeaderStatus}>
                  Connection details
                </span>
              </div>
              <div className={styles.urlInputRow}>
                <input
                  type="text"
                  readOnly
                  value={mcpServerUrl}
                  className={styles.urlInputText}
                />
                <button
                  type="button"
                  onClick={() => copyField(mcpServerUrl, "sseUrl")}
                  className={`${styles.copyBtn} ${copiedField === "sseUrl" ? styles.copyBtnCopied : ""}`}
                >
                  {copiedField === "sseUrl" ? (
                    <CheckIcon size={13} color={colors.TextOverlay} />
                  ) : (
                    <ClipboardIcon size={13} color="currentColor" />
                  )}
                  <span>{copiedField === "sseUrl" ? "Copied" : "Copy"}</span>
                </button>
              </div>
            </div>

            {/* OpenAI ChatGPT Plugin & MCP Connection Details */}
            {authStrategy?.strategyType === "oauth2" &&
              (authStrategy.authorizationEndpoint || authStrategy.tokenEndpoint) && (
                <div className={`${styles.urlBox} ${styles.oauthBox}`}>
                  <div className={styles.urlBoxHeader}>
                    <span className={styles.oauthBoxTitle}>
                      <SparklesIcon size={16} color="currentColor" />
                      <strong>OpenAI ChatGPT Plugin & OAuth Settings</strong>
                    </span>
                    <span className={styles.oauthBoxBadge}>RFC 9728 Ready</span>
                  </div>

                  <div className={styles.oauthInputsCol}>
                    <div className={styles.oauthGrid}>
                      <div>
                        <label className={styles.oauthFieldLabel}>
                          Authorization URL (Login):
                        </label>
                        <div className={styles.urlInputRow}>
                          <input
                            type="text"
                            readOnly
                            value={authStrategy.authorizationEndpoint || ""}
                            className={styles.urlInputText}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              copyField(
                                authStrategy.authorizationEndpoint || "",
                                "authUrl",
                              )
                            }
                            className={`${styles.copyBtn} ${copiedField === "authUrl" ? styles.copyBtnCopied : ""}`}
                          >
                            {copiedField === "authUrl" ? (
                              <CheckIcon size={13} color={colors.TextOverlay} />
                            ) : (
                              <ClipboardIcon size={13} color="currentColor" />
                            )}
                            <span>
                              {copiedField === "authUrl" ? "Copied" : "Copy"}
                            </span>
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className={styles.oauthFieldLabel}>
                          Token URL:
                        </label>
                        <div className={styles.urlInputRow}>
                          <input
                            type="text"
                            readOnly
                            value={authStrategy.tokenEndpoint || ""}
                            className={styles.urlInputText}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              copyField(
                                authStrategy.tokenEndpoint || "",
                                "tokenUrl",
                              )
                            }
                            className={`${styles.copyBtn} ${copiedField === "tokenUrl" ? styles.copyBtnCopied : ""}`}
                          >
                            {copiedField === "tokenUrl" ? (
                              <CheckIcon size={13} color={colors.TextOverlay} />
                            ) : (
                              <ClipboardIcon size={13} color="currentColor" />
                            )}
                            <span>
                              {copiedField === "tokenUrl" ? "Copied" : "Copy"}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

            {/* Stats Cards */}
            <div className={styles.statsGrid}>
              <div className={styles.statCard}>
                <div className={`${styles.statValue} ${styles.statValIndigo}`}>
                  {processedApis.length}
                </div>
                <div className={styles.statLabel}>Connected APIs</div>
              </div>

              <div className={styles.statCard}>
                <div className={`${styles.statValue} ${styles.statValEmerald}`}>
                  {selectedLayout?.toUpperCase() || "DASHBOARD"}
                </div>
                <div className={styles.statLabel}>Widget Layout</div>
              </div>

              <div className={styles.statCard}>
                <div className={`${styles.statValue} ${styles.statValPurple}`}>
                  MCP SSE
                </div>
                <div className={styles.statLabel}>Protocol Mode</div>
              </div>
            </div>

            {/* Launch Action */}
            <div className={styles.successActionRow}>
              <button
                type="button"
                onClick={launchDashboard}
                className={styles.launchDashboardBtn}
              >
                <RocketIcon size={18} color={colors.TextOverlay} />
                <span>Continue to Onboarding Dashboard</span>
                <RightArrowIcon size={16} color="currentColor" />
              </button>
            </div>
          </motion.div>
        )}
      </motion.div>
    </div>
  );
};

export default OnboardingSuccess;
