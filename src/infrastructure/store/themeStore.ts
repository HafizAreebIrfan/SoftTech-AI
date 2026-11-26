import { useEffect } from "react";
import { create } from "zustand";
import { darkColors, lightColors, palettePrimitives, ThemeColors } from "../../utils/theme/colors";

const THEME_KEY = "usertheme";

type ThemeStore = {
  isDark: boolean;
  colors: ThemeColors;
  toggleTheme: () => void;
};

const getSystemIsDark = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-color-scheme: dark)").matches;

const getSavedTheme = () => {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(THEME_KEY);
};

const getInitialIsDark = () => {
  const savedTheme = getSavedTheme();
  if (savedTheme !== null) return savedTheme === "dark";
  return getSystemIsDark();
};

export const useThemeStore = create<ThemeStore>()((set) => ({
  isDark: getInitialIsDark(),
  colors: getInitialIsDark() ? darkColors : lightColors,
  toggleTheme: () =>
    set((state) => {
      const nextIsDark = !state.isDark;
      if (typeof window !== "undefined") {
        window.localStorage.setItem(THEME_KEY, nextIsDark ? "dark" : "light");
      }
      return {
        isDark: nextIsDark,
        colors: nextIsDark ? darkColors : lightColors,
      };
    }),
}));

const isHex = (color?: string): color is string =>
  typeof color === "string" &&
  /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(color.trim());

const parseHex = (hex: string): [number, number, number] => {
  let c = hex.trim().replace("#", "");
  if (c.length === 3)
    c = c
      .split("")
      .map((x) => x + x)
      .join("");
  const num = parseInt(c, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
};

const darken = (hex: string, percent = 12): string => {
  if (!isHex(hex)) return hex;
  const [r, g, b] = parseHex(hex);
  const factor = 1 - percent / 100;
  const dr = Math.max(0, Math.floor(r * factor));
  const dg = Math.max(0, Math.floor(g * factor));
  const db = Math.max(0, Math.floor(b * factor));
  return `#${((1 << 24) + (dr << 16) + (dg << 8) + db).toString(16).slice(1)}`;
};

const readableOn = (hex: string): string => {
  if (!isHex(hex)) return "#ffffff";
  const [r, g, b] = parseHex(hex);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 128 ? "#0f172a" : "#ffffff";
};

export const useApplyGlobalThemeVars = (accent?: string) => {
  const colors = useThemeStore((state) => state.colors);
  const isDark = useThemeStore((state) => state.isDark);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    for (const [name, rgb] of Object.entries(palettePrimitives)) {
      root.style.setProperty(`--palette-${name}`, rgb);
    }

    // Header & Navigation
    root.style.setProperty("--app-header-bg", colors.Headerbackground);
    root.style.setProperty("--app-header-box-shadow", colors.HeaderBoxShadow);
    root.style.setProperty(
      "--app-header-bottom-border",
      colors.HeaderBottomBorder,
    );
    root.style.setProperty("--app-header-item-color", colors.HeaderItemColor);
    root.style.setProperty(
      "--app-header-item-hover",
      colors.HeaderItemHoverColor,
    );
    root.style.setProperty(
      "--app-header-item-active",
      colors.HeaderItemActiveColor,
    );
    root.style.setProperty("--app-header-icon-color", colors.HeaderIconColor);

    // Global Backgrounds
    root.style.setProperty("--app-bg", colors.Background);
    root.style.setProperty("--app-bg-secondary", colors.BackgroundSecondary);
    root.style.setProperty("--app-bg-elevated", colors.SurfaceElevated);
    root.style.setProperty("--app-brand-panel-bg", colors.BrandPanelBackground);
    root.style.setProperty("--app-brand-panel-text", colors.BrandPanelText);
    root.style.setProperty("--app-brand-panel-muted", colors.BrandPanelMuted);
    root.style.setProperty("--app-brand-panel-border", colors.BrandPanelBorder);
    root.style.setProperty("--app-border-secondary", colors.BorderSecondary);
    root.style.setProperty("--app-overlay-shadow", colors.OverlayShadow);
    root.style.setProperty("--app-box-shadow", colors.OverlayShadow);
    root.style.setProperty("--app-backdrop-bg", colors.BackdropBg);
    root.style.setProperty("--app-cardactive-bg", colors.CardActiveBg);
    root.style.setProperty("--app-cardhover-bg", colors.CardHoverBg);
    root.style.setProperty(
      "--app-cardactive-heading",
      colors.CardActiveHeading,
    );
    root.style.setProperty("--app-cardhover-heading", colors.CardHoverHeading);
    root.style.setProperty("--app-cardactive-desc", colors.CardActiveDesc);
    root.style.setProperty(
      "--app-cardactivestepcount-bg",
      colors.CardActiveStepCountBg,
    );
    root.style.setProperty(
      "--app-cardactivestepcount-text",
      colors.CardActiveStepCountText,
    );
    root.style.setProperty("--app-cardcomplete-bg", colors.CardCompleteBg);
    root.style.setProperty("--app-cardcomplete-text", colors.CardCompleteText);
    root.style.setProperty(
      "--app-cardcomplete-border",
      colors.CardCompleteBorder,
    );
    root.style.setProperty(
      "--app-ui-selection-card-background",
      colors.UISelectionCardBackground,
    );

    // Cards
    root.style.setProperty("--app-surface", colors.Card);
    root.style.setProperty("--app-card", colors.Card);
    root.style.setProperty("--app-card-secondary", colors.CardSecondary);
    root.style.setProperty("--app-card-border", colors.CardBorder);
    root.style.setProperty(
      "--app-card-border-secondary",
      colors.CardBorderSecondary,
    );
    root.style.setProperty("--app-card-active-border", colors.CardActiveBorder);
    root.style.setProperty(
      "--app-success-screen-icon-bg",
      colors.SuccessScreenIconBg,
    );
    root.style.setProperty(
      "--app-success-screen-icon-color",
      colors.SuccessScreenIconColor,
    );

    // Typography
    root.style.setProperty("--app-text-primary", colors.TextPrimary);
    root.style.setProperty("--app-text-secondary", colors.TextSecondary);
    root.style.setProperty("--app-text-overlay", colors.TextOverlay);
    root.style.setProperty("--app-text-heading", colors.TextHeading);
    root.style.setProperty("--app-text-body", colors.TextBody);
    root.style.setProperty("--app-text-grad-1", colors.TextGradientOne);
    root.style.setProperty("--app-text-grad-2", colors.TextGradientTwo);
    root.style.setProperty("--app-text-grad-3", colors.TextGradientThree);
    root.style.setProperty(
      "--app-text-highlighted-heading",
      colors.TextHighlightedHeading,
    );

    // Buttons & Interactivity
    root.style.setProperty("--app-accent", colors.ButtonGradientOne); // Fallback
    root.style.setProperty("--app-accent-hover", colors.ButtonGradientTwo); // Fallback
    root.style.setProperty("--app-btn-grad-1", colors.ButtonGradientOne);
    root.style.setProperty("--app-btn-grad-2", colors.ButtonGradientTwo);
    root.style.setProperty("--app-btn-secondary", colors.ButtonSecondary);

    // 3-Tier Buttons
    root.style.setProperty("--app-btn-primary-bg", colors.ButtonPrimaryBg);
    root.style.setProperty("--app-btn-primary-text", colors.ButtonPrimaryText);
    root.style.setProperty(
      "--app-btn-primary-hover",
      colors.ButtonPrimaryHover,
    );
    root.style.setProperty("--app-btn-secondary-bg", colors.ButtonSecondaryBg);
    root.style.setProperty(
      "--app-btn-secondary-text",
      colors.ButtonSecondaryText,
    );
    root.style.setProperty(
      "--app-btn-secondary-border",
      colors.ButtonSecondaryBorder,
    );
    root.style.setProperty(
      "--app-btn-secondary-hover",
      colors.ButtonSecondaryHover,
    );
    root.style.setProperty("--app-btn-tertiary-bg", colors.ButtonTertiaryBg);
    root.style.setProperty(
      "--app-btn-tertiary-text",
      colors.ButtonTertiaryText,
    );
    root.style.setProperty(
      "--app-btn-tertiary-hover",
      colors.ButtonTertiaryHover,
    );
    root.style.setProperty("--app-button-secondary", colors.ButtonSecondary); // Fallback
    root.style.setProperty(
      "--app-delete-api-button-bg",
      colors.DeleteAPIButtonBg,
    );
    root.style.setProperty(
      "--app-delete-api-button-border",
      colors.DeleteAPIButtonBorder,
    );
    root.style.setProperty(
      "--app-delete-api-button-text",
      colors.DeleteAPIButtonText,
    );
    root.style.setProperty(
      "--app-delete-api-button-bg-hover",
      colors.DeleteAPIButtonBgHover,
    );
    root.style.setProperty(
      "--app-delete-api-button-border-hover",
      colors.DeleteAPIButtonBorderHover,
    );
    root.style.setProperty(
      "--app-delete-api-button-text-hover",
      colors.DeleteAPIButtonTextHover,
    );
    root.style.setProperty(
      "--app-query-params-button-icon",
      colors.QueryParamsButtonIcon,
    );
    root.style.setProperty(
      "--app-query-params-button-bg",
      colors.QueryParamsButtonBg,
    );
    root.style.setProperty(
      "--app-query-params-button-text",
      colors.QueryParamsButtonText,
    );
    root.style.setProperty(
      "--app-query-params-button-border",
      colors.QueryParamsButtonBorder,
    );
    root.style.setProperty(
      "--app-query-params-button-bg-hover",
      colors.QueryParamsButtonBgHover,
    );
    root.style.setProperty(
      "--app-toggle-table-view-bg",
      colors.ToggleTableTextViewBg,
    );
    root.style.setProperty(
      "--app-toggle-table-view-border",
      colors.ToggleTableTextViewBorder,
    );
    root.style.setProperty("--app-errorbtn-bg", colors.ErrorButtonBg);
    root.style.setProperty("--app-errorbtn-text", colors.ErrorButtonText);
    root.style.setProperty("--app-errorbtn-border", colors.ErrorButtonBorder);
    root.style.setProperty("--app-errorbtn-hover", colors.ErrorButtonHover);

    // Header specific Buttons
    root.style.setProperty(
      "--app-header-btn-grad-1",
      colors.HeaderButtonGradientOne,
    );
    root.style.setProperty(
      "--app-header-btn-grad-2",
      colors.HeaderButtonGradientTwo,
    );
    root.style.setProperty(
      "--app-header-btn-grad-text",
      colors.HeaderButtonGradientText,
    );
    root.style.setProperty(
      "--app-header-btn-secondary",
      colors.HeaderButtonSecondary,
    );
    root.style.setProperty(
      "--app-header-btn-secondary-text",
      colors.HeaderButtonSecondaryText,
    );

    // Pricing Buttons
    root.style.setProperty("--app-btn-pricing", colors.ButtonPricing);
    root.style.setProperty("--app-btn-pricing-text", colors.ButtonPricingText);
    root.style.setProperty(
      "--app-btn-pricing-secondary",
      colors.ButtonPricingSecondary,
    );
    root.style.setProperty(
      "--app-btn-pricing-secondary-text",
      colors.ButtonPricingSecondaryText,
    );

    // Overlay Buttons
    root.style.setProperty("--app-btn-overlay", colors.ButtonOverlay);
    root.style.setProperty("--app-btn-overlay-text", colors.ButtonOverlayText);
    root.style.setProperty(
      "--app-btn-overlay-secondary",
      colors.ButtonOverlaySecondary,
    );
    root.style.setProperty(
      "--app-btn-overlay-secondary-text",
      colors.ButtonOverlaySecondaryText,
    );

    // Footer
    root.style.setProperty("--app-footer-text", colors.FooterText);
    root.style.setProperty("--app-footer-heading", colors.FooterHeading);

    // Other System Styles
    root.style.setProperty("--app-border", colors.Border);
    root.style.setProperty("--app-border-primary", colors.CardBorder);
    root.style.setProperty("--app-border-hover", colors.CardActiveBorder);
    root.style.setProperty("--app-card-hover-bg", colors.CardHoverBg);
    root.style.setProperty("--app-highlight-glow", colors.GlassBorder);
    root.style.setProperty("--app-bg-grad-1", colors.BackgroundGradientOne);
    root.style.setProperty("--app-bg-grad-2", colors.BackgroundGradientTwo);
    root.style.setProperty("--app-rating-icon", colors.RatingIconColor);
    root.style.setProperty("--app-icon-color", colors.IconColor);
    root.style.setProperty("--app-warning-text", colors.WarningText);
    root.style.setProperty(
      "--app-warning-background",
      colors.WarningBackground,
    );
    root.style.setProperty("--app-warning-border", colors.WarningBorder);

    // Wavy and Brand colors mapping
    root.style.setProperty("--app-wavy-indigo", colors.WavyIndigo);
    root.style.setProperty("--app-wavy-purple", colors.WavyPurple);
    root.style.setProperty("--app-wavy-blue", colors.WavyBlue);
    root.style.setProperty("--app-wavy-emerald", colors.WavyEmerald);
    root.style.setProperty("--app-wavy-fuchsia", colors.WavyFuchsia);
    root.style.setProperty("--app-wavy-white", colors.WavyWhite);
    root.style.setProperty("--app-brand-indigo", colors.BrandIndigo);
    root.style.setProperty("--app-brand-indigo-hover", colors.BrandIndigoHover);
    root.style.setProperty("--app-brand-emerald", colors.BrandEmerald);
    root.style.setProperty(
      "--app-brand-emerald-hover",
      colors.BrandEmeraldHover,
    );
    root.style.setProperty("--app-brand-blue", colors.BrandBlue);
    root.style.setProperty("--app-brand-blue-hover", colors.BrandBlueHover);
    root.style.setProperty("--app-brand-fuchsia", colors.BrandFuchsia);
    root.style.setProperty(
      "--app-brand-fuchsia-hover",
      colors.BrandFuchsiaHover,
    );
    root.style.setProperty("--app-border-error", colors.Bordererror);
    root.style.setProperty(
      "--app-logout-button-background",
      colors.LogoutButtonBackground,
    );
    root.style.setProperty("--app-glass-bg", colors.GlassBg);
    root.style.setProperty("--app-glass-border", colors.GlassBorder);
    root.style.setProperty(
      "--app-glass-border-secondary",
      colors.GlassBorderSecondary,
    );
    root.style.setProperty("--app-method-get-bg", colors.MethodGetBg);
    root.style.setProperty("--app-method-get-text", colors.MethodGetText);
    root.style.setProperty("--app-method-get-border", colors.MethodGetBorder);
    root.style.setProperty("--app-method-post-bg", colors.MethodPostBg);
    root.style.setProperty("--app-method-post-text", colors.MethodPostText);
    root.style.setProperty("--app-method-post-border", colors.MethodPostBorder);
    root.style.setProperty("--app-method-put-bg", colors.MethodPutBg);
    root.style.setProperty("--app-method-put-text", colors.MethodPutText);
    root.style.setProperty("--app-method-put-border", colors.MethodPutBorder);
    root.style.setProperty("--app-method-patch-bg", colors.MethodPatchBg);
    root.style.setProperty("--app-method-patch-text", colors.MethodPatchText);
    root.style.setProperty(
      "--app-method-patch-border",
      colors.MethodPatchBorder,
    );
    root.style.setProperty("--app-method-delete-bg", colors.MethodDeleteBg);
    root.style.setProperty("--app-method-delete-text", colors.MethodDeleteText);
    root.style.setProperty(
      "--app-method-delete-border",
      colors.MethodDeleteBorder,
    );
    root.style.setProperty("--app-dynamic-badge-bg", colors.DynamicBadgeBg);
    root.style.setProperty(
      "--app-dynamic-badge-border",
      colors.DynamicBadgeBorder,
    );
    root.style.setProperty("--app-dynamic-badge-text", colors.DynamicBadgeText);
    root.style.setProperty("--app-success-badge-bg", colors.SuccessBadgeBg);
    root.style.setProperty("--app-success-badge-text", colors.SuccessBadgeText);
    root.style.setProperty(
      "--app-success-badge-border",
      colors.SuccessBadgeBorder,
    );
    root.style.setProperty("--app-error-badge-bg", colors.ErrorBadgeBg);
    root.style.setProperty("--app-error-badge-text", colors.ErrorBadgeText);
    root.style.setProperty("--app-error-badge-border", colors.ErrorBadgeBorder);
    root.style.setProperty("--app-table-divider", colors.TableDivider);
    root.style.setProperty("--app-auth-icon", colors.AuthIconColor);
    root.style.setProperty("--app-test-api-btn-text", colors.TestApiBtnText);
    root.style.setProperty("--app-upload-sample-btn-bg", colors.UploadSampleBtnBg);
    root.style.setProperty("--app-upload-sample-btn-border", colors.UploadSampleBtnBorder);
    root.style.setProperty("--app-upload-sample-btn-text", colors.UploadSampleBtnText);

    /*--*/
    /* Widget Theme Variables */
    root.style.setProperty("--widget-container-bg", colors.WidgetContainerBg);
    root.style.setProperty(
      "--widget-container-border",
      colors.WidgetContainerBorder,
    );
    root.style.setProperty("--widget-card-bg", colors.WidgetCardBg);
    root.style.setProperty("--widget-card-border", colors.WidgetCardBorder);
    root.style.setProperty("--widget-card-hover", colors.WidgetCardHover);
    root.style.setProperty("--widget-header-title", colors.WidgetHeaderTitle);
    root.style.setProperty(
      "--widget-header-subtitle",
      colors.WidgetHeaderSubtitle,
    );
    root.style.setProperty("--widget-metric-val", colors.WidgetMetricVal);
    root.style.setProperty("--widget-metric-label", colors.WidgetMetricLabel);
    root.style.setProperty("--widget-badge-bg", colors.WidgetBadgeBg);
    root.style.setProperty("--widget-badge-text", colors.WidgetBadgeText);
    root.style.setProperty("--widget-badge-border", colors.WidgetBadgeBorder);
    root.style.setProperty("--widget-chart-primary", colors.WidgetChartPrimary);
    root.style.setProperty(
      "--widget-chart-secondary",
      colors.WidgetChartSecondary,
    );
    root.style.setProperty("--widget-chart-grid", colors.WidgetChartGrid);

    // Palette Swatches
    root.style.setProperty("--swatch-indigo", colors.SwatchIndigo);
    root.style.setProperty("--swatch-emerald", colors.SwatchEmerald);
    root.style.setProperty("--swatch-crimson", colors.SwatchCrimson);
    root.style.setProperty("--swatch-ocean", colors.SwatchOcean);
    root.style.setProperty("--swatch-violet", colors.SwatchViolet);
    root.style.setProperty("--swatch-amber", colors.SwatchAmber);
    root.style.setProperty("--swatch-slate", colors.SwatchSlate);

    // Widget Accent Variables
    const effectiveAccent = isHex(accent) ? accent.trim() : colors.BrandIndigo;
    const accentHover = darken(effectiveAccent, 12);
    const accentContrast = readableOn(effectiveAccent);

    root.style.setProperty("--widget-accent", effectiveAccent);
    root.style.setProperty("--widget-accent-hover", accentHover);
    root.style.setProperty("--widget-accent-contrast", accentContrast);
    root.style.setProperty("--BrandIndigo", effectiveAccent);

    root.setAttribute("data-theme", isDark ? "dark" : "light");
  }, [colors, isDark, accent]);
};
