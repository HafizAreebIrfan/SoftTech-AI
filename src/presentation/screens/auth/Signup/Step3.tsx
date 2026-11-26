import viewStyles from "../../../../styles/Step3.presentation.module.css";
import React, { FC, useEffect, useState, useMemo } from "react";
import { useNavigate } from "@tanstack/react-router";
import { motion } from "motion/react";
import { useThemeStore, useAuthStore, useSignupStore } from "../../../../hooks";
import { useCssVariables } from "../../../../hooks/useCssVariables";
import {
  CheckIcon,
  LeftArrowIcon,
  RightArrowIcon,
  SlidersIcon,
} from "../../../../assets/icons";
import { showToast } from "../../../../utils/toast";
import { SimulatedWidgetPreview } from "../../../components/common/SimulatedWidgetPreview";
import styles from "../../../../styles/signup.module.css";

const SignupStep3: FC = () => {
  const navigate = useNavigate();
  const { colors } = useThemeStore();
  const {
    companyId,
    selectedLayout,
    selectedThemeColor = colors.SwatchIndigo,
    selectedAudienceDefault = "customer",
    apisList = [],
    stepOneData,
    setSelectedThemeColor,
    setSelectedAudienceDefault,
    updateApiField,
    clearSignupProgress,
  } = useSignupStore();
  const { setAuth, isAuthenticated } = useAuthStore();
  const themeRef = useCssVariables<HTMLDivElement>({
    "--signup-selected-accent": selectedThemeColor,
  });

  const PRESET_COLOR_SWATCHES = useMemo(
    () => [
      { name: "Indigo Neon", token: "indigo", hex: colors.SwatchIndigo },
      { name: "Emerald Mint", token: "emerald", hex: colors.SwatchEmerald },
      { name: "Crimson Coral", token: "crimson", hex: colors.SwatchCrimson },
      { name: "Ocean Blue", token: "ocean", hex: colors.SwatchOcean },
      { name: "Cyber Violet", token: "violet", hex: colors.SwatchViolet },
      { name: "Sunset Amber", token: "amber", hex: colors.SwatchAmber },
      { name: "Slate Stealth", token: "slate", hex: colors.SwatchSlate },
    ],
    [colors],
  );

  // Audience Tab Visibility Intelligence
  const { hasAudienceTabs, calculatedAudienceDefault } = useMemo(() => {
    if (!apisList || apisList.length === 0) {
      return {
        hasAudienceTabs: false,
        calculatedAudienceDefault: "customer" as const,
      };
    }

    const hasAdmin = apisList.some((api) => api.audience === "admin");
    const hasCustomer = apisList.some(
      (api) => api.audience === "customer" || !api.audience,
    );

    if (hasAdmin && hasCustomer) {
      return {
        hasAudienceTabs: true,
        calculatedAudienceDefault: "customer" as const,
      };
    }

    if (hasAdmin && !hasCustomer) {
      return {
        hasAudienceTabs: false,
        calculatedAudienceDefault: "admin" as const,
      };
    }

    return {
      hasAudienceTabs: false,
      calculatedAudienceDefault: "customer" as const,
    };
  }, [apisList]);

  const [activeAudienceTab, setActiveAudienceTab] = useState<
    "customer" | "admin"
  >(selectedAudienceDefault === "admin" ? "admin" : "customer");

  useEffect(() => {
    if (setSelectedAudienceDefault) {
      setSelectedAudienceDefault(calculatedAudienceDefault);
    }
  }, [calculatedAudienceDefault, setSelectedAudienceDefault]);

  const handleAudienceChange = (tab: "customer" | "admin") => {
    setActiveAudienceTab(tab);
    if (setSelectedAudienceDefault) {
      setSelectedAudienceDefault(tab);
    }
  };

  useEffect(() => {
    if (!companyId && !isAuthenticated) {
      navigate({ to: "/signup/company", replace: true });
    }
  }, [companyId, isAuthenticated, navigate]);

  const handleStepThreeSubmit = () => {
    if (!companyId) {
      navigate({ to: "/signup/company", replace: true });
      return;
    }

    navigate({ to: "/signup/onboarding-success" });
  };

  const handleColorChange = (hex: string) => {
    if (setSelectedThemeColor) {
      setSelectedThemeColor(hex);
    }
  };

  return (
    <motion.div
      key="signup-step-3"
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      className={styles.step3Wrapper}
    >
      <div
        className={[styles.signupcard, viewStyles.surface1].filter(Boolean).join(" ")}
        ref={themeRef}
      >
        <div className={styles.step3Grid}>
          {/* Left Pane (~30%): Theme Swatches & Brand Styling */}
          <div className={styles.step3LeftPane}>
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  Onboarding Step 2 of 2
                </span>
              </div>
              <h2
                className={[styles.step3Title, viewStyles.heading2].filter(Boolean).join(" ")}

              >
                Brand Theme & Styling
              </h2>
              <p
                className={[styles.step3Desc, viewStyles.paragraph3].filter(Boolean).join(" ")}

              >
                Choose your primary brand accent color. SoftTech AI's MCP engine
                dynamically themes your ChatGPT widgets to match your brand
                identity.
              </p>
            </div>

            {/* Color Swatches Grid */}
            <div>
              <label
                className={[styles.step3Label, viewStyles.text4].filter(Boolean).join(" ")}

              >
                Brand Color Palette
              </label>
              <div className={styles.swatchGrid}>
                {PRESET_COLOR_SWATCHES.map((swatch) => {
                  const isSelected =
                    selectedThemeColor.toLowerCase() ===
                    swatch.hex.toLowerCase();
                  return (
                    <button
                      key={swatch.name}
                      type="button"
                      onClick={() => handleColorChange(swatch.hex)}
                      title={swatch.name}
                      className={[styles.swatchBtn, viewStyles.swatch, (isSelected ? viewStyles.button5 : viewStyles.button6)].filter(Boolean).join(" ")}
                      data-swatch={swatch.token}
                      aria-pressed={isSelected}
                    >
                      {isSelected && (
                        <CheckIcon size={14} color={colors.TextOverlay} />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Hex Color Picker Input */}
            <div>
              <label
                className={[styles.step3Label, viewStyles.text7].filter(Boolean).join(" ")}

              >
                Custom HEX Accent Color
              </label>
              <div
                className={[styles.hexInputRow, viewStyles.surface8].filter(Boolean).join(" ")}

              >
                <input
                  type="color"
                  value={selectedThemeColor}
                  onChange={(e) => handleColorChange(e.target.value)}
                  className={styles.hexColorInput}
                />
                <input
                  type="text"
                  value={selectedThemeColor}
                  onChange={(e) => handleColorChange(e.target.value)}
                  placeholder={colors.SwatchIndigo}
                  className={[styles.hexTextInput, viewStyles.text9].filter(Boolean).join(" ")}

                />
              </div>
            </div>

            {/* AI Auto-Prediction Summary Card */}
            <div
              className={[styles.aiSummaryCard, viewStyles.surface10].filter(Boolean).join(" ")}

            >
              <div className={styles.aiSummaryHeader}>
                <SlidersIcon size={14} color={colors.BrandIndigo} />
                <span
                  className={[styles.aiSummaryTitle, viewStyles.text11].filter(Boolean).join(" ")}

                >
                  AI Layout Prediction Active
                </span>
              </div>
              <p
                className={[styles.aiSummaryText, viewStyles.paragraph12].filter(Boolean).join(" ")}

              >
                SoftTech AI automatically formats your {apisList.length || 1}{" "}
                API(s) into responsive multi-block views (Metrics + Cards + Data
                Tables) dynamically per chat query.
              </p>
            </div>
          </div>

          {/* Right Pane (~60%): Interactive Live Widget Preview */}
          <div className={styles.step3RightPane}>
            {/* Audience Tabs (Rendered ONLY if hasAudienceTabs is true) */}
            {hasAudienceTabs && (
              <div
                className={[styles.audienceTabsContainer, viewStyles.surface13].filter(Boolean).join(" ")}

              >
                <button
                  type="button"
                  onClick={() => handleAudienceChange("customer")}
                  className={[styles.audienceTabBtn, (activeAudienceTab === "customer" ? viewStyles.button14 : viewStyles.button15), (activeAudienceTab === "customer" ? viewStyles.button16 : viewStyles.button17)].filter(Boolean).join(" ")}
                >
                  Customer View
                </button>
                <button
                  type="button"
                  onClick={() => handleAudienceChange("admin")}
                  className={[styles.audienceTabBtn, (activeAudienceTab === "admin" ? viewStyles.button18 : viewStyles.button19), (activeAudienceTab === "admin" ? viewStyles.button20 : viewStyles.button21)].filter(Boolean).join(" ")}
                >
                  Admin View
                </button>
              </div>
            )}

            {/* Real Simulated Live Widget Component */}
            <SimulatedWidgetPreview
              activeAudience={activeAudienceTab}
              accentColor={selectedThemeColor}
            />
          </div>
        </div>

        {/* Full-Width Configured MCP Tools & Widgets Section */}
        {apisList.length > 0 && (
          <div
            className={[styles.apiConfigSection, viewStyles.element22].filter(Boolean).join(" ")}

          >
            <div className={styles.apiConfigHeader}>
              <div className={styles.apiConfigTitleCol}>
                <h3
                  className={[styles.apiConfigHeading, viewStyles.heading23].filter(Boolean).join(" ")}

                >
                  MCP Tools & Widgets
                </h3>
                <p
                  className={[styles.apiConfigSubheading, viewStyles.paragraph24].filter(Boolean).join(" ")}

                >
                  Manage per-tool ChatGPT interactive widget UI and Map View
                  toggles.
                </p>
              </div>
              <div
                className={[styles.apiConfigStats, viewStyles.surface25].filter(Boolean).join(" ")}

              >
                <span className={viewStyles.text26} >
                  {apisList.filter((a) => a.isWidgetEnabled !== false).length} /{" "}
                  {apisList.length} Active
                </span>
              </div>
            </div>

            <div className={styles.apiConfigList}>
              {apisList.map((api, idx) => {
                const isWidgetOn = api.isWidgetEnabled !== false;
                const isMapOn = Boolean(api.isMapViewEnabled);

                return (
                  <div
                    key={api.id || idx}
                    className={[styles.apiConfigRow, viewStyles.surface27].filter(Boolean).join(" ")}

                  >
                    {/* Left: Method + Name + Endpoint */}
                    <div className={styles.apiConfigRowLeft}>
                      <span
                        className={`${styles.apiMethodBadge} ${viewStyles.methodBadge}`}
                        data-method={api.apiMethod || "GET"}
                      >
                        {api.apiMethod || "GET"}
                      </span>
                      <div className={styles.apiConfigInfo}>
                        <span
                          className={[styles.apiConfigName, viewStyles.text28].filter(Boolean).join(" ")}

                          title={api.apiName || `API Endpoint #${idx + 1}`}
                        >
                          {api.apiName || `API Endpoint #${idx + 1}`}
                        </span>
                        <span
                          className={[styles.apiConfigEndpoint, viewStyles.text29].filter(Boolean).join(" ")}

                          title={api.apiEndpoint}
                        >
                          {api.apiEndpoint}
                        </span>
                      </div>
                    </div>

                    {/* Right: Inline Toggles */}
                    <div className={styles.apiConfigRowRight}>
                      {/* Widget Toggle */}
                      <div className={styles.toggleGroup}>
                        <span
                          className={[styles.toggleLabel, (isWidgetOn ? viewStyles.text30 : viewStyles.text31)].filter(Boolean).join(" ")}

                        >
                          Widget
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isWidgetOn}
                          title={
                            isWidgetOn
                              ? "Disable Widget UI"
                              : "Enable Widget UI"
                          }
                          onClick={() => {
                            const nextVal = !isWidgetOn;
                            updateApiField(api.id, "isWidgetEnabled", nextVal);
                          }}
                          className={`${styles.toggleSwitch} ${isWidgetOn ? `${styles.toggleSwitchActive} ${viewStyles.toggleOn}` : viewStyles.toggleOff}`}
                        >
                          <span className={styles.toggleThumb} />
                        </button>
                      </div>

                      {/* Map Toggle */}
                      <div className={styles.toggleGroup}>
                        <span
                          className={[styles.toggleLabel, (isWidgetOn && isMapOn ? viewStyles.text32 : viewStyles.text33), (isWidgetOn ? viewStyles.element34 : viewStyles.element35)].filter(Boolean).join(" ")}

                        >
                          Map
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isMapOn}
                          disabled={!isWidgetOn}
                          title={
                            !isWidgetOn
                              ? "Enable Widget UI first to activate Map View"
                              : isMapOn
                                ? "Disable Map View"
                                : "Enable Map View"
                          }
                          onClick={() => {
                            if (isWidgetOn) {
                              updateApiField(
                                api.id,
                                "isMapViewEnabled",
                                !isMapOn,
                              );
                            }
                          }}
                          className={[`${styles.toggleSwitch} ${isMapOn && isWidgetOn ? styles.toggleSwitchActive : ""}`, (isWidgetOn ? viewStyles.button36 : viewStyles.button37), (isWidgetOn ? viewStyles.button38 : viewStyles.button39), (isMapOn && isWidgetOn ? viewStyles.toggleOn : viewStyles.toggleOff)].filter(Boolean).join(" ")}
                        >
                          <span className={styles.toggleThumb} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* FOOTER ACTION BAR FOR STEP 3 */}
        <div
          className={[styles.step3Footer, viewStyles.element40].filter(Boolean).join(" ")}

        >
          <button
            onClick={() => navigate({ to: "/signup/onboarding-step1" })}
            className={[styles.step3BackBtn, viewStyles.button41].filter(Boolean).join(" ")}

          >
            <LeftArrowIcon size={16} color={colors.IconColor} /> Back to
            Onboarding Step 1
          </button>

          <div className={styles.step3RightFooter}>
            <span
              className={[styles.step3Indicator, viewStyles.text42].filter(Boolean).join(" ")}

            >
              Onboarding Step 2 of 2
            </span>
            <button
              onClick={handleStepThreeSubmit}
              className={[`${styles.btn}`, viewStyles.button43].filter(Boolean).join(" ")}

            >
              Finalize & Provision AI{" "}
              <RightArrowIcon size={14} color="currentColor" className={viewStyles.inlineIcon} />
            </button>
          </div>
        </div>
      </div>
    </motion.div>
  );
};

export default SignupStep3;
