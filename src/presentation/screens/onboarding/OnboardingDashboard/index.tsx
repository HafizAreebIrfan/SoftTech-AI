import { FC, useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, Outlet, useRouterState } from "@tanstack/react-router";
import { motion, AnimatePresence } from "motion/react";
import {
  CheckIcon,
  HelpIcon,
  MoonIcon,
  RocketIcon,
  SunIcon,
  SparklesIcon,
  RightArrowIcon,
  CloseIcon,
  CodeIcon,
  TerminalIcon,
  ShieldLockIcon,
} from "../../../../assets/icons";
import { useAuthStore, useThemeStore } from "../../../../hooks";
import { showToast } from "../../../../utils/toast/toasts";
import { logout } from "../../../../adapters/api/authApi";
import { getDashboardOnboardingStep } from "../../auth/Signup/Onboarding/onboardingStep";
import styles from "../../../../styles/onboardingDashboard.module.css";

const OnboardingDashboard: FC = () => {
  const navigate = useNavigate();
  const { isDark, toggleTheme } = useThemeStore();
  const { user, setOnboardingStep, clearAuth } = useAuthStore();

  // Active step: 1 (MCP Simulation), 2 (Plan Selection), 3 (ChatGPT Deployment)
  const currentStep = Math.min(getDashboardOnboardingStep(user), 3);

  // Modals
  const [isExitModalOpen, setIsExitModalOpen] = useState(false);
  const [isHelpModalOpen, setIsHelpModalOpen] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const exitDialogRef = useRef<HTMLDivElement>(null);
  const helpDialogRef = useRef<HTMLDivElement>(null);
  const exitCloseRef = useRef<HTMLButtonElement>(null);
  const helpCloseRef = useRef<HTMLButtonElement>(null);
  const exitReturnFocusRef = useRef<HTMLElement | null>(null);
  const helpReturnFocusRef = useRef<HTMLElement | null>(null);

  const stepItems = [
    {
      step: 1,
      segment: "mcp",
      route: "/mcp_simulation",
      title: "1. Test MCP & APIs",
      desc: "Simulate tool calls & ChatGPT widgets",
      detail:
        "Validate your connected APIs against the Model Context Protocol. Run live prompts to test ChatGPT action schemas, inspect tool execution, and view dynamic response widgets.",
      badge: "STEP 1 OF 3 • PROTOCOL SIMULATION",
      cta: "Launch MCP Simulation",
      icon: TerminalIcon,
    },
    {
      step: 2,
      segment: "plans",
      route: "/plans",
      title: "2. Plan & billing details",
      desc: "Choose a plan and save your selection",
      detail:
        "Compare the plans, review billing contact details and save your choice. Starter can be activated for free; paid plans remain pending until payment is available.",
      badge: "STEP 2 OF 3 • PLAN SELECTION",
      cta: "Choose a plan",
      icon: CodeIcon,
    },
    {
      step: 3,
      segment: "deploy",
      route: "/deployment",
      title: "3. Connect your MCP server",
      desc: "Client setup and an OpenAI draft package",
      detail:
        "Copy your registered MCP URL for Claude, Cursor, Claude Code or Gemini, or prepare an OpenAI plugin ZIP. Connection, OAuth and directory submission still require separate verification.",
      badge: "STEP 3 OF 3 • CLIENT CONNECTION",
      cta: "Open connector setup",
      icon: RocketIcon,
    },
  ];

  const activeStepConfig =
    stepItems.find((s) => s.step === currentStep) || stepItems[0];

  // A nested step screen is mounted when the URL is /onboarding_dashboard/mcp|plans|deploy.
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const activeSegment =
    stepItems
      .map((item) => item.segment)
      .find((segment) =>
        pathname.startsWith(`/onboarding_dashboard/${segment}`),
      ) || null;

  const handleStepClick = (item: (typeof stepItems)[0]) => {
    // Steps stay locked until the current one is completed — never skip ahead.
    if (item.step > currentStep) {
      showToast(
        `Complete step ${currentStep} first to unlock this step.`,
        "warning",
      );
      return;
    }
    navigate({ to: `/onboarding_dashboard/${item.segment}` });
  };

  const closeExitModal = useCallback(() => {
    if (!isExiting) setIsExitModalOpen(false);
  }, [isExiting]);
  const closeHelpModal = useCallback(() => setIsHelpModalOpen(false), []);

  useEffect(() => {
    const isExit = isExitModalOpen;
    const isHelp = isHelpModalOpen;
    if (!isExit && !isHelp) return;

    const dialogRef = isExit ? exitDialogRef : helpDialogRef;
    const closeRef = isExit ? exitCloseRef : helpCloseRef;
    const returnFocusRef = isExit ? exitReturnFocusRef : helpReturnFocusRef;
    const closeDialog = isExit ? closeExitModal : closeHelpModal;
    returnFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const frame = window.requestAnimationFrame(() => closeRef.current?.focus());

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeDialog();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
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

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      returnFocusRef.current?.focus();
    };
  }, [closeExitModal, closeHelpModal, isExitModalOpen, isHelpModalOpen]);

  const handleConfirmExit = async () => {
    setIsExiting(true);
    try {
      // 1. Save step to store & localStorage
      setOnboardingStep(currentStep);

      // 2. Call backend logout cleanly
      try {
        await logout();
      } catch (e) {
        console.warn("Logout error:", e);
      }

      clearAuth();
      showToast("Progress saved! You can resume anytime.", "info");
      navigate({ to: "/login", replace: true });
    } catch (err) {
      clearAuth();
      navigate({ to: "/login", replace: true });
    } finally {
      setIsExiting(false);
      setIsExitModalOpen(false);
    }
  };

  return (
    <div className={styles.pageShell}>
      <header className={styles.topbar}>
        <div className={styles.brandGroup}>
          <button
            type="button"
            className={styles.brandLogo}
            onClick={() => navigate({ to: "/onboarding_dashboard" })}
            aria-label="Go to setup console overview"
          >
            SoftTech AI
          </button>
          <span className={styles.brandBadge}>Setup Console</span>
        </div>

        <div className={styles.headerActions}>
          <div className={styles.userBadge}>
            <div className={styles.userAvatar}>
              {user?.name ? user.name.slice(0, 2).toUpperCase() : "AC"}
            </div>
            <span className={styles.userText}>
              {user?.name || user?.email || "Account"}
            </span>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className={styles.headerIconBtn}
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
            aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
            aria-pressed={isDark}
          >
            {isDark ? (
              <SunIcon size={18} color="currentColor" />
            ) : (
              <MoonIcon size={18} color="currentColor" />
            )}
          </button>

          <button
            type="button"
            className={styles.headerIconBtn}
            onClick={() => setIsHelpModalOpen(true)}
            title="Help & Guidance"
            aria-label="Help"
          >
            <HelpIcon size={18} color="currentColor" />
          </button>

          <button
            type="button"
            className={styles.exitButton}
            onClick={() => setIsExitModalOpen(true)}
          >
            Save & Exit
          </button>
        </div>
      </header>

      <div className={styles.mainWrapper}>
        <div className={styles.wizardContainer}>
          <aside className={styles.stepperSidebar}>
            <div>
              <div className={styles.stepperHeader}>
                <span className={styles.stepperKicker}>
                  <SparklesIcon size={13} color="currentColor" /> SETUP WORKFLOW
                </span>
                <h2 className={styles.stepperTitle}>
                  {user?.name || "Account"} Setup
                </h2>
                <p className={styles.stepperSubtitle}>
                  Follow the 3 guided steps to validate your MCP tools and
                  deploy to ChatGPT.
                </p>
              </div>

              <div className={styles.stepsList} aria-label="Setup steps">
                {stepItems.map((item, idx) => {
                  const isLocked = item.step > currentStep;
                  const isPast = currentStep > item.step;
                  // Highlight the row of the mounted sub-screen, otherwise the
                  // current workflow step.
                  const isActive = activeSegment
                    ? item.segment === activeSegment
                    : currentStep === item.step;

                  return (
                    <div key={item.step}>
                      <a
                        href={`/onboarding_dashboard/${item.segment}`}
                        className={`${styles.stepRow} ${isActive ? styles.stepRowActive : ""} ${
                          isLocked ? styles.stepRowLocked : ""
                        }`}
                        aria-current={isActive ? "step" : undefined}
                        aria-disabled={isLocked || undefined}
                        onClick={(e) => {
                          e.preventDefault();
                          if (isLocked) {
                            showToast(
                              `Complete step ${currentStep} first to unlock this step.`,
                              "warning",
                            );
                            return;
                          }
                          handleStepClick(item);
                        }}
                      >
                        <div className={styles.stepIndicatorCol}>
                          <div
                            className={`${styles.stepBadgeCircle} ${
                              isPast
                                ? styles.badgeCompleted
                                : isActive
                                  ? styles.badgeActive
                                  : isLocked
                                    ? styles.badgeLocked
                                    : styles.badgePending
                            }`}
                          >
                            {isPast ? (
                              <CheckIcon size={16} color="#ffffff" />
                            ) : (
                              item.step
                            )}
                          </div>
                        </div>

                        <div className={styles.stepInfoCol}>
                          <span
                            className={`${styles.stepLabel} ${
                              isActive ? styles.stepLabelActive : ""
                            }`}
                          >
                            {item.title}
                          </span>
                          <span className={styles.stepDesc}>
                            {isLocked ? "🔒 " : ""}
                            {item.desc}
                          </span>
                        </div>
                      </a>

                      {idx < stepItems.length - 1 && (
                        <div className={styles.stepConnectorIndent} aria-hidden="true">
                          <div
                            className={`${styles.stepConnectingLine} ${
                              isPast ? styles.lineCompleted : ""
                            }`}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Assistance Card */}
            <div className={styles.sidebarHelpCard}>
              <div className={styles.helpCardTop}>
                <HelpIcon size={16} color="currentColor" />
                <span>Need Assistance?</span>
              </div>
              <p className={styles.helpCardText}>
                Our protocol engineers can help configure custom API tools,
                OAuth2, and OpenAPI schemas.
              </p>
              <button
                type="button"
                className={styles.helpCardLink}
                onClick={() => setIsHelpModalOpen(true)}
              >
                Read MCP Guide ↗
              </button>
            </div>
          </aside>

          {/* Main Hub Overview — or the mounted nested step screen */}
          <main className={styles.hubMainContent}>
            {activeSegment ? (
              <Outlet />
            ) : (
              <>
                {/* Active Step Highlight Banner */}
                <div className={styles.hubHeaderBanner}>
                  <div className={styles.hubBannerLeft}>
                    <span className={styles.hubBannerKicker}>
                      {activeStepConfig.badge}
                    </span>
                    <h3 className={styles.hubBannerTitle}>
                      {activeStepConfig.title}
                    </h3>
                    <p className={styles.hubBannerDesc}>
                      {activeStepConfig.detail}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleStepClick(activeStepConfig)}
                    className={styles.hubBannerBtn}
                  >
                    <span>{activeStepConfig.cta} ↗</span>
                  </button>
                </div>

                {/* 3 Step Stage Cards */}
                <div className={styles.hubCardGrid}>
                  {stepItems.map((item) => {
                    const isLocked = item.step > currentStep;
                    const isCompleted = currentStep > item.step;
                    const isCurrent = currentStep === item.step;
                    const StepIcon = item.icon;

                    return (
                      <div
                        key={item.step}
                        className={`${styles.hubStageCard} ${
                          isCurrent ? styles.hubStageCardActive : ""
                        }`}
                      >
                        <div className="flex flex-col gap-3">
                          <div className={styles.hubStageHeader}>
                            <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400">
                              <StepIcon size={20} color="currentColor" />
                            </div>
                            <span
                              className={`${styles.hubStagePill} ${
                                isCompleted
                                  ? styles.pillCompleted
                                  : isCurrent
                                    ? styles.pillActive
                                    : styles.pillPending
                              }`}
                            >
                              {isCompleted
                                ? "✓ Completed"
                                : isCurrent
                                  ? "● In Progress"
                                  : "🔒 Upcoming"}
                            </span>
                          </div>

                          <div className={styles.hubStageBody}>
                            <h4 className={styles.hubStageTitle}>
                              {item.title}
                            </h4>
                            <p className={styles.hubStageDesc}>{item.detail}</p>
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={isLocked}
                          aria-disabled={isLocked || undefined}
                          onClick={() => handleStepClick(item)}
                          className={`${styles.hubStageBtn} ${
                            isCurrent ? styles.hubStageBtnActive : ""
                          } ${isLocked ? styles.hubStageBtnDisabled : ""}`}
                        >
                          <span>
                            {isLocked ? "Complete previous step" : item.cta}
                          </span>
                          {!isLocked && (
                            <RightArrowIcon size={14} color="currentColor" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </main>
        </div>
      </div>

      {isExitModalOpen && (
        <div
          className={styles.modalBackdrop}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeExitModal();
          }}
        >
          <div
            ref={exitDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="dashboard-exit-title"
            aria-describedby="dashboard-exit-description"
            aria-busy={isExiting}
            className={styles.modalCard}
          >
            <div className={styles.modalHeader}>
              <h3 id="dashboard-exit-title" className={styles.modalTitle}>
                Save Progress &amp; Exit?
              </h3>
              <button
                ref={exitCloseRef}
                type="button"
                className={styles.modalCloseBtn}
                onClick={closeExitModal}
                disabled={isExiting}
                aria-label="Close save and exit dialog"
              >
                <CloseIcon size={18} color="currentColor" />
              </button>
            </div>

            <p id="dashboard-exit-description" className={styles.modalText}>
              Your current setup progress (Step {currentStep} of 3) will be
              preserved in your account. You will be safely signed out and can
              resume your onboarding anytime by logging back in.
            </p>

            <div className={styles.modalActionsRow}>
              <button
                type="button"
                className={styles.modalCancelBtn}
                onClick={closeExitModal}
                disabled={isExiting}
              >
                Stay Here
              </button>
              <button
                type="button"
                className={styles.modalConfirmBtn}
                onClick={handleConfirmExit}
                disabled={isExiting}
              >
                {isExiting ? "Saving & Exiting..." : "Save & Exit"}
              </button>
            </div>
          </div>
        </div>
      )}

      {isHelpModalOpen && (
        <div
          className={styles.modalBackdrop}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeHelpModal();
          }}
        >
          <div
            ref={helpDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="dashboard-help-title"
            aria-describedby="dashboard-help-description"
            className={styles.modalCard}
          >
            <div className={styles.modalHeader}>
              <h3 id="dashboard-help-title" className={styles.modalTitle}>
                Model Context Protocol (MCP) Guide
              </h3>
              <button
                ref={helpCloseRef}
                type="button"
                className={styles.modalCloseBtn}
                onClick={closeHelpModal}
                aria-label="Close MCP guide dialog"
              >
                <CloseIcon size={18} color="currentColor" />
              </button>
            </div>

            <p id="dashboard-help-description" className={styles.modalText}>
              <strong>What is MCP?</strong>
              standard that enables AI models like ChatGPT to securely call
              external tools and retrieve live structured business data.
            </p>

            <p className={styles.modalText}>
              <strong>How it works with SoftTech AI:</strong>
              <br />
              1. <strong>Tools:</strong> Your REST APIs are automatically
              synthesized into OpenAPI 3.1 MCP tool declarations.
              <br />
              2. <strong>Widgets:</strong> Responses are transformed into
              interactive ChatGPT cards and charts.
              <br />
              3. <strong>Gateway:</strong> A low-latency SSE tunnel relays
              queries between OpenAI and your endpoints securely.
            </p>

            <div className={styles.modalActionsRow}>
              <button
                type="button"
                className={styles.modalCancelBtn}
                onClick={closeHelpModal}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OnboardingDashboard;
