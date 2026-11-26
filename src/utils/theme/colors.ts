export type ThemeColors = {
  // --- Surface & Structural Tokens ---
  Background: string;
  BackgroundSecondary: string;
  BorderSecondary: string;
  SurfaceElevated: string;
  BrandPanelBackground: string;
  BrandPanelText: string;
  BrandPanelMuted: string;
  BrandPanelBorder: string;
  OverlayShadow: string;
  BackdropBg: string;
  CardActiveBg: string;
  CardHoverBg: string;
  CardActiveHeading: string;
  CardHoverHeading: string;
  CardActiveDesc: string;
  CardActiveStepCountBg: string;
  CardActiveStepCountText: string;
  CardCompleteBg: string;
  CardCompleteText: string;
  CardCompleteBorder: string;

  Headerbackground: string;
  HeaderBoxShadow: string;
  HeaderBottomBorder: string;
  HeaderItemColor: string;
  HeaderItemHoverColor: string;
  HeaderItemActiveColor: string;
  HeaderIconColor: string;

  // --- Cards & Elevation ---
  Card: string;
  CardSecondary: string;
  CardBorder: string;
  CardBorderSecondary: string;
  CardActiveBorder: string;

  // --- Success Screen ---
  SuccessScreenIconBg: string;
  SuccessScreenIconColor: string;

  // --- Typography ---
  TextPrimary: string;
  TextSecondary: string;
  TextOverlay: string;
  TextHeading: string;
  TextBody: string;
  TextGradientOne: string;
  TextGradientTwo: string;
  TextGradientThree: string;
  TextHighlightedHeading: string;

  // --- 3-Tier Button System ---
  // Tier 1: Primary (Brand Gradient / High Emphasis)
  ButtonPrimaryBg: string;
  ButtonPrimaryText: string;
  ButtonPrimaryHover: string;
  ButtonGradientOne: string;
  ButtonGradientTwo: string;

  // Tier 2: Secondary (Card Background + Slate Border / Medium Emphasis)
  ButtonSecondaryBg: string;
  ButtonSecondaryText: string;
  ButtonSecondaryBorder: string;
  ButtonSecondaryHover: string;
  ButtonSecondary: string;

  // Tier 3: Tertiary (Ghost / Subtle / Low Emphasis)
  ButtonTertiaryBg: string;
  ButtonTertiaryText: string;
  ButtonTertiaryHover: string;

  // Header, Pricing, & Overlay Button Aliases (Backward-Compatibility)
  HeaderButtonGradientOne: string;
  HeaderButtonGradientTwo: string;
  HeaderButtonGradientText: string;
  HeaderButtonSecondary: string;
  HeaderButtonSecondaryText: string;
  ButtonPricing: string;
  ButtonPricingText: string;
  ButtonPricingSecondary: string;
  ButtonPricingSecondaryText: string;
  ButtonOverlay: string;
  ButtonOverlayText: string;
  ButtonOverlaySecondary: string;
  ButtonOverlaySecondaryText: string;
  ErrorButtonBg: string;
  ErrorButtonText: string;
  ErrorButtonBorder: string;
  ErrorButtonHover: string;

  // --- Footer ---
  FooterText: string;
  FooterHeading: string;

  // --- Borders & Dividers ---
  Border: string;
  DividerColor: string;
  TableDivider: string;
  Bordererror: string;
  BackgroundGradientOne: string;
  BackgroundGradientTwo: string;

  // --- Icons ---
  RatingIconColor: string;
  AuthIconColor: string;
  IconColor: string;
  OverlayIconColor: string;

  // --- Interactive States & Feedback ---
  UISelectionCardBackground: string;
  WarningText: string;
  WarningBackground: string;
  WarningBorder: string;
  LogoutButtonBackground: string;

  // --- Wavy Background & Brand Accents (Purple / Blue / Indigo) ---
  WavyIndigo: string;
  WavyPurple: string;
  WavyBlue: string;
  WavyEmerald: string;
  WavyFuchsia: string;
  WavyWhite: string;

  BrandIndigo: string;
  BrandIndigoHover: string;
  BrandEmerald: string;
  BrandEmeraldHover: string;
  BrandBlue: string;
  BrandBlueHover: string;
  BrandFuchsia: string;
  BrandFuchsiaHover: string;

  // --- Glassmorphism ---
  GlassBg: string;
  GlassBorder: string;
  GlassBorderSecondary: string;

  // --- HTTP Method Chips ---
  MethodGetBg: string;
  MethodGetText: string;
  MethodGetBorder: string;
  MethodPostBg: string;
  MethodPostText: string;
  MethodPostBorder: string;
  MethodPutBg: string;
  MethodPutText: string;
  MethodPutBorder: string;
  MethodPatchBg: string;
  MethodPatchText: string;
  MethodPatchBorder: string;
  MethodDeleteBg: string;
  MethodDeleteText: string;
  MethodDeleteBorder: string;

  // --- Badges & Actions ---
  DynamicBadgeBg: string;
  DynamicBadgeBorder: string;
  DynamicBadgeText: string;
  SuccessBadgeBg: string;
  SuccessBadgeText: string;
  SuccessBadgeBorder: string;
  ErrorBadgeBg: string;
  ErrorBadgeText: string;
  ErrorBadgeBorder: string;

  DeleteAPIButtonBg: string;
  DeleteAPIButtonBorder: string;
  DeleteAPIButtonText: string;
  DeleteAPIButtonBgHover: string;
  DeleteAPIButtonBorderHover: string;
  DeleteAPIButtonTextHover: string;

  QueryParamsButtonIcon: string;
  QueryParamsButtonBg: string;
  QueryParamsButtonText: string;
  QueryParamsButtonBorder: string;
  QueryParamsButtonBgHover: string;

  ToggleTableTextViewBg: string;
  ToggleTableTextViewBorder: string;

  TestApiBtnBg: string;
  TestApiBtnText: string;
  UploadSampleBtnBg: string;
  UploadSampleBtnBorder: string;
  UploadSampleBtnText: string;
  SuccessBtnBg: string;
  ModalBackdrop: string;

  // --- Widget Theme Tokens ---
  WidgetContainerBg: string;
  WidgetContainerBorder: string;
  WidgetCardBg: string;
  WidgetCardBorder: string;
  WidgetCardHover: string;
  WidgetHeaderTitle: string;
  WidgetHeaderSubtitle: string;
  WidgetMetricVal: string;
  WidgetMetricLabel: string;
  WidgetBadgeBg: string;
  WidgetBadgeText: string;
  WidgetBadgeBorder: string;
  WidgetChartPrimary: string;
  WidgetChartSecondary: string;
  WidgetChartGrid: string;

  // --- Palette Swatches ---
  SwatchIndigo: string;
  SwatchEmerald: string;
  SwatchCrimson: string;
  SwatchOcean: string;
  SwatchViolet: string;
  SwatchAmber: string;
  SwatchSlate: string;
};

// ==========================================
// DARK THEME (Surface: #0b0f19 | Card: #1e293b | On-Top: #475569)
// ==========================================
export const darkColors: ThemeColors = {
  // Surface & Structural
  Background: "#06080dff",
  BackgroundSecondary: "#18191cff",
  BorderSecondary: "#18191cff",
  SurfaceElevated: "#2f2f2fff",
  BrandPanelBackground: "#17142a",
  BrandPanelText: "#f8fafc",
  BrandPanelMuted: "#c1bdd4",
  BrandPanelBorder: "rgba(193, 189, 212, 0.2)",
  OverlayShadow: "rgba(0, 0, 0, 0.75)",
  BackdropBg: "#000000c1",
  CardActiveBg: "#221e3bff",
  CardHoverBg: "#4f46e5",
  CardActiveHeading: "#6366f1",
  CardHoverHeading: "#ffffff",
  CardActiveDesc: "#94a3b8",
  CardActiveStepCountBg: "#6366f1ff",
  CardActiveStepCountText: "#ffffffff",
  CardCompleteBg: "#10b981",
  CardCompleteText: "#ffffff",
  CardCompleteBorder: "#34d399",

  Headerbackground: "#0b0f19",
  HeaderBoxShadow: "rgba(0, 0, 0, 0.45)",
  HeaderBottomBorder: "rgba(255, 255, 255, 0.08)",
  HeaderItemColor: "#94a3b8",
  HeaderItemHoverColor: "#a5b4fc",
  HeaderItemActiveColor: "#818cf8",
  HeaderIconColor: "#94a3b8",

  // Cards
  Card: "#1e293b",
  CardSecondary: "#334155",
  CardBorder: "rgba(255, 255, 255, 0.08)",
  CardBorderSecondary: "#475569",
  CardActiveBorder: "#6366f1",

  //Success Screen
  SuccessScreenIconBg: "#4f46e5",
  SuccessScreenIconColor: "#ffffff",

  // Typography
  TextPrimary: "#f8fafc",
  TextSecondary: "#94a3b8",
  TextOverlay: "#ffffff",
  TextHeading: "#f8fafc",
  TextBody: "#94a3b8",
  TextGradientOne: "#6366f1",
  TextGradientTwo: "#8b5cf6",
  TextGradientThree: "#3b82f6",
  TextHighlightedHeading: "#818cf8",

  // 3-Tier Buttons
  // 1. Primary: Indigo-to-Purple brand gradient
  ButtonPrimaryBg: "linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)",
  ButtonPrimaryText: "#ffffff",
  ButtonPrimaryHover: "#4338ca",
  ButtonGradientOne: "#4f46e5",
  ButtonGradientTwo: "#7c3aed",

  // 2. Secondary: Slate card background with elevated border
  ButtonSecondaryBg: "#1e293b",
  ButtonSecondaryText: "#f8fafc",
  ButtonSecondaryBorder: "#475569",
  ButtonSecondaryHover: "#334155",
  ButtonSecondary: "#1e293b",

  // 3. Tertiary: Transparent ghost with smooth hover
  ButtonTertiaryBg: "transparent",
  ButtonTertiaryText: "#94a3b8",
  ButtonTertiaryHover: "rgba(255, 255, 255, 0.08)",

  // Legacy Button Aliases
  HeaderButtonGradientOne: "#4f46e5",
  HeaderButtonGradientTwo: "#7c3aed",
  HeaderButtonGradientText: "#ffffff",
  HeaderButtonSecondary: "transparent",
  HeaderButtonSecondaryText: "#94a3b8",

  ButtonPricing: "#6366f1",
  ButtonPricingText: "#ffffff",
  ButtonPricingSecondary: "#1e293b",
  ButtonPricingSecondaryText: "#f8fafc",

  ButtonOverlay: "#ffffff",
  ButtonOverlayText: "#4f46e5",
  ButtonOverlaySecondary: "transparent",
  ButtonOverlaySecondaryText: "#ffffff",

  ErrorButtonBg: "#ef4444",
  ErrorButtonText: "#ffffff",
  ErrorButtonBorder: "#ef4444",
  ErrorButtonHover: "#dc2626",

  // Footer
  FooterText: "#94a3b8",
  FooterHeading: "#f8fafc",

  // Borders & Dividers
  Border: "#475569",
  DividerColor: "#334155",
  TableDivider: "rgba(255, 255, 255, 0.08)",
  Bordererror: "#ef4444",

  BackgroundGradientOne: "rgba(79, 70, 229, 0.15)",
  BackgroundGradientTwo: "rgba(124, 58, 237, 0.12)",

  // Icons
  RatingIconColor: "#fbbf24",
  AuthIconColor: "#94a3b8",
  IconColor: "#94a3b8",
  OverlayIconColor: "#ffffff",

  // Interactive & Feedback
  UISelectionCardBackground: "rgba(99, 102, 241, 0.12)",
  WarningText: "#f59e0b",
  WarningBackground: "rgba(245, 158, 11, 0.10)",
  WarningBorder: "rgba(245, 158, 11, 0.25)",
  LogoutButtonBackground: "rgba(239, 68, 68, 0.08)",

  // Wavy Accents (Indigo / Purple / Blue)
  WavyIndigo: "#818cf8",
  WavyPurple: "#c084fc",
  WavyBlue: "#60a5fa",
  WavyEmerald: "#34d399",
  WavyFuchsia: "#e879f9",
  WavyWhite: "rgba(255, 255, 255, 0.65)",

  BrandIndigo: "#6366f1",
  BrandIndigoHover: "#4f46e5",
  BrandEmerald: "#10b981",
  BrandEmeraldHover: "#059669",
  BrandBlue: "#3b82f6",
  BrandBlueHover: "#2563eb",
  BrandFuchsia: "#c026d3",
  BrandFuchsiaHover: "#a21caf",

  // Glassmorphism
  GlassBg: "rgba(15, 23, 42, 0.75)",
  GlassBorder: "rgba(255, 255, 255, 0.08)",
  GlassBorderSecondary: "rgba(255, 255, 255, 0.04)",

  // HTTP Methods
  MethodGetBg: "rgba(16, 185, 129, 0.12)",
  MethodGetText: "#34d399",
  MethodGetBorder: "rgba(16, 185, 129, 0.28)",

  MethodPostBg: "rgba(99, 102, 241, 0.15)",
  MethodPostText: "#818cf8",
  MethodPostBorder: "rgba(99, 102, 241, 0.35)",

  MethodPutBg: "rgba(245, 158, 11, 0.12)",
  MethodPutText: "#fbbf24",
  MethodPutBorder: "rgba(245, 158, 11, 0.28)",

  MethodPatchBg: "rgba(6, 182, 212, 0.12)",
  MethodPatchText: "#22d3ee",
  MethodPatchBorder: "rgba(6, 182, 212, 0.28)",

  MethodDeleteBg: "rgba(239, 68, 68, 0.12)",
  MethodDeleteText: "#f87171",
  MethodDeleteBorder: "rgba(239, 68, 68, 0.28)",

  // Badges & Actions
  DynamicBadgeBg: "rgba(99, 102, 241, 0.12)",
  DynamicBadgeBorder: "rgba(99, 102, 241, 0.32)",
  DynamicBadgeText: "#818cf8",

  SuccessBadgeBg: "rgba(16, 185, 129, 0.12)",
  SuccessBadgeText: "#34d399",
  SuccessBadgeBorder: "rgba(16, 185, 129, 0.28)",

  ErrorBadgeBg: "rgba(239, 68, 68, 0.12)",
  ErrorBadgeText: "#f87171",
  ErrorBadgeBorder: "rgba(239, 68, 68, 0.28)",

  DeleteAPIButtonBg: "rgba(239, 68, 68, 0.12)",
  DeleteAPIButtonBorder: "rgba(239, 68, 68, 0.28)",
  DeleteAPIButtonText: "#f87171",
  DeleteAPIButtonBgHover: "#dc2626",
  DeleteAPIButtonBorderHover: "rgba(239, 68, 68, 0.50)",
  DeleteAPIButtonTextHover: "#ffffff",

  QueryParamsButtonIcon: "#818cf8",
  QueryParamsButtonBg: "rgba(99, 102, 241, 0.12)",
  QueryParamsButtonText: "#818cf8",
  QueryParamsButtonBorder: "rgba(99, 102, 241, 0.25)",
  QueryParamsButtonBgHover: "rgba(99, 102, 241, 0.20)",

  ToggleTableTextViewBg: "rgba(255, 255, 255, 0.05)",
  ToggleTableTextViewBorder: "rgba(255, 255, 255, 0.10)",

  TestApiBtnBg: "linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)",
  TestApiBtnText: "#ffffff",

  UploadSampleBtnBg: "rgba(99, 102, 241, 0.12)",
  UploadSampleBtnBorder: "rgba(99, 102, 241, 0.28)",
  UploadSampleBtnText: "#818cf8",

  SuccessBtnBg: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
  ModalBackdrop: "rgba(0, 0, 0, 0.82)",

  // Widget Theme Tokens
  WidgetContainerBg: "#0b0f19",
  WidgetContainerBorder: "#475569",
  WidgetCardBg: "#1e293b",
  WidgetCardBorder: "#334155",
  WidgetCardHover: "#334155",
  WidgetHeaderTitle: "#f8fafc",
  WidgetHeaderSubtitle: "#94a3b8",
  WidgetMetricVal: "#818cf8",
  WidgetMetricLabel: "#94a3b8",
  WidgetBadgeBg: "rgba(99, 102, 241, 0.15)",
  WidgetBadgeText: "#a5b4fc",
  WidgetBadgeBorder: "rgba(99, 102, 241, 0.30)",
  WidgetChartPrimary: "#6366f1",
  WidgetChartSecondary: "#8b5cf6",
  WidgetChartGrid: "rgba(255, 255, 255, 0.08)",

  // Swatches
  SwatchIndigo: "#6366f1",
  SwatchEmerald: "#10b981",
  SwatchCrimson: "#ef4444",
  SwatchOcean: "#3b82f6",
  SwatchViolet: "#a855f7",
  SwatchAmber: "#f59e0b",
  SwatchSlate: "#475569",
};

// ==========================================
// LIGHT THEME (Surface: #ffffff | Card: #eff5fc | On-Top: #e2e8f0)
// ==========================================
export const lightColors: ThemeColors = {
  // Surface & Structural
  Background: "#ffffff",
  BackgroundSecondary: "#f1f7fcff",
  BorderSecondary: "#f1f7fcff",
  SurfaceElevated: "#e2e8f0",
  BrandPanelBackground: "#211b39",
  BrandPanelText: "#ffffff",
  BrandPanelMuted: "#d4cde9",
  BrandPanelBorder: "rgba(212, 205, 233, 0.24)",
  OverlayShadow: "rgba(15, 23, 42, 0.08)",
  BackdropBg: "#000000c1",
  CardActiveBg: "#e5e1faff",
  CardHoverBg: "#4f46e5",
  CardActiveHeading: "#6366f1",
  CardHoverHeading: "#ffffff",
  CardActiveDesc: "#94a3b8",
  CardActiveStepCountBg: "#6366f1ff",
  CardActiveStepCountText: "#ffffffff",
  CardCompleteBg: "#10b981",
  CardCompleteText: "#ffffff",
  CardCompleteBorder: "#34d399",

  Headerbackground: "#ffffff",
  HeaderBoxShadow: "rgba(15, 23, 42, 0.05)",
  HeaderBottomBorder: "#e2e8f0",
  HeaderItemColor: "#64748b",
  HeaderItemHoverColor: "#4f46e5",
  HeaderItemActiveColor: "#4f46e5",
  HeaderIconColor: "#64748b",

  // Cards
  Card: "#eff5fc",
  CardSecondary: "#e2e8f0",
  CardBorder: "#e2e8f0",
  CardBorderSecondary: "#cbd5e1",
  CardActiveBorder: "#4f46e5",

  //Success Screen
  SuccessScreenIconBg: "#7c3aed",
  SuccessScreenIconColor: "#ffffff",

  // Typography
  TextPrimary: "#0f172a",
  TextSecondary: "#64748b",
  TextOverlay: "#ffffff",
  TextHeading: "#0f172a",
  TextBody: "#475569",
  TextGradientOne: "#4f46e5",
  TextGradientTwo: "#7c3aed",
  TextGradientThree: "#2563eb",
  TextHighlightedHeading: "#4f46e5",

  // 3-Tier Buttons
  // 1. Primary: Indigo-to-Purple brand gradient
  ButtonPrimaryBg: "linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)",
  ButtonPrimaryText: "#ffffff",
  ButtonPrimaryHover: "#4338ca",
  ButtonGradientOne: "#4f46e5",
  ButtonGradientTwo: "#7c3aed",

  // 2. Secondary: Light card surface with slate-200 border
  ButtonSecondaryBg: "#eff5fc",
  ButtonSecondaryText: "#0f172a",
  ButtonSecondaryBorder: "#e2e8f0",
  ButtonSecondaryHover: "#e2e8f0",
  ButtonSecondary: "#eff5fc",

  // 3. Tertiary: Transparent ghost with smooth hover
  ButtonTertiaryBg: "transparent",
  ButtonTertiaryText: "#64748b",
  ButtonTertiaryHover: "rgba(15, 23, 42, 0.05)",

  // Legacy Button Aliases
  HeaderButtonGradientOne: "#4f46e5",
  HeaderButtonGradientTwo: "#7c3aed",
  HeaderButtonGradientText: "#ffffff",
  HeaderButtonSecondary: "transparent",
  HeaderButtonSecondaryText: "#475569",

  ButtonPricing: "#4f46e5",
  ButtonPricingText: "#ffffff",
  ButtonPricingSecondary: "#eff5fc",
  ButtonPricingSecondaryText: "#0f172a",

  ButtonOverlay: "#ffffff",
  ButtonOverlayText: "#4f46e5",
  ButtonOverlaySecondary: "transparent",
  ButtonOverlaySecondaryText: "#ffffff",

  ErrorButtonBg: "#ef4444",
  ErrorButtonText: "#ffffff",
  ErrorButtonBorder: "#ef4444",
  ErrorButtonHover: "#dc2626",

  // Footer
  FooterText: "#64748b",
  FooterHeading: "#0f172a",

  // Borders & Dividers
  Border: "#e2e8f0",
  DividerColor: "#e2e8f0",
  TableDivider: "#e2e8f0",
  Bordererror: "#dc2626",

  BackgroundGradientOne: "#e0e7ff",
  BackgroundGradientTwo: "#ede9fe",

  // Icons
  RatingIconColor: "#d97706",
  AuthIconColor: "#64748b",
  IconColor: "#64748b",
  OverlayIconColor: "#ffffff",

  // Interactive & Feedback
  UISelectionCardBackground: "rgba(79, 70, 229, 0.08)",
  WarningText: "#b45309",
  WarningBackground: "rgba(245, 158, 11, 0.08)",
  WarningBorder: "rgba(180, 83, 9, 0.20)",
  LogoutButtonBackground: "rgba(220, 38, 38, 0.06)",

  // Wavy Accents (Indigo / Purple / Blue)
  WavyIndigo: "#4f46e5",
  WavyPurple: "#7c3aed",
  WavyBlue: "#2563eb",
  WavyEmerald: "#059669",
  WavyFuchsia: "#c026d3",
  WavyWhite: "rgba(15, 23, 42, 0.55)",

  BrandIndigo: "#4f46e5",
  BrandIndigoHover: "#4338ca",
  BrandEmerald: "#059669",
  BrandEmeraldHover: "#047857",
  BrandBlue: "#2563eb",
  BrandBlueHover: "#1d4ed8",
  BrandFuchsia: "#c026d3",
  BrandFuchsiaHover: "#a21caf",

  // Glassmorphism
  GlassBg: "rgba(255, 255, 255, 0.85)",
  GlassBorder: "#e2e8f0",
  GlassBorderSecondary: "#f1f5f9",

  // HTTP Methods
  MethodGetBg: "rgba(16, 185, 129, 0.10)",
  MethodGetText: "#059669",
  MethodGetBorder: "rgba(16, 185, 129, 0.25)",

  MethodPostBg: "rgba(99, 102, 241, 0.12)",
  MethodPostText: "#4f46e5",
  MethodPostBorder: "rgba(99, 102, 241, 0.28)",

  MethodPutBg: "rgba(217, 119, 6, 0.10)",
  MethodPutText: "#b45309",
  MethodPutBorder: "rgba(217, 119, 6, 0.22)",

  MethodPatchBg: "rgba(13, 148, 136, 0.10)",
  MethodPatchText: "#0f766e",
  MethodPatchBorder: "rgba(13, 148, 136, 0.22)",

  MethodDeleteBg: "rgba(220, 38, 38, 0.09)",
  MethodDeleteText: "#dc2626",
  MethodDeleteBorder: "rgba(220, 38, 38, 0.22)",

  // Badges & Actions
  DynamicBadgeBg: "rgba(79, 70, 229, 0.09)",
  DynamicBadgeBorder: "rgba(79, 70, 229, 0.25)",
  DynamicBadgeText: "#4f46e5",

  SuccessBadgeBg: "rgba(16, 185, 129, 0.10)",
  SuccessBadgeText: "#059669",
  SuccessBadgeBorder: "rgba(16, 185, 129, 0.24)",

  ErrorBadgeBg: "rgba(220, 38, 38, 0.09)",
  ErrorBadgeText: "#dc2626",
  ErrorBadgeBorder: "rgba(220, 38, 38, 0.22)",

  DeleteAPIButtonBg: "rgba(220, 38, 38, 0.08)",
  DeleteAPIButtonBorder: "rgba(220, 38, 38, 0.22)",
  DeleteAPIButtonText: "#dc2626",
  DeleteAPIButtonBgHover: "#dc2626",
  DeleteAPIButtonBorderHover: "rgba(220, 38, 38, 0.40)",
  DeleteAPIButtonTextHover: "#ffffff",

  QueryParamsButtonIcon: "#4f46e5",
  QueryParamsButtonBg: "rgba(79, 70, 229, 0.08)",
  QueryParamsButtonText: "#4f46e5",
  QueryParamsButtonBorder: "rgba(79, 70, 229, 0.20)",
  QueryParamsButtonBgHover: "rgba(79, 70, 229, 0.14)",

  ToggleTableTextViewBg: "#f1f5f9",
  ToggleTableTextViewBorder: "#e2e8f0",

  TestApiBtnBg: "linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%)",
  TestApiBtnText: "#ffffff",

  UploadSampleBtnBg: "rgba(79, 70, 229, 0.08)",
  UploadSampleBtnBorder: "rgba(79, 70, 229, 0.22)",
  UploadSampleBtnText: "#4f46e5",

  SuccessBtnBg: "linear-gradient(135deg, #059669 0%, #10b981 100%)",
  ModalBackdrop: "rgba(15, 23, 42, 0.60)",

  // Widget Theme Tokens
  WidgetContainerBg: "#ffffff",
  WidgetContainerBorder: "#e2e8f0",
  WidgetCardBg: "#eff5fc",
  WidgetCardBorder: "#e2e8f0",
  WidgetCardHover: "#e2e8f0",
  WidgetHeaderTitle: "#0f172a",
  WidgetHeaderSubtitle: "#64748b",
  WidgetMetricVal: "#4f46e5",
  WidgetMetricLabel: "#64748b",
  WidgetBadgeBg: "rgba(79, 70, 229, 0.10)",
  WidgetBadgeText: "#4f46e5",
  WidgetBadgeBorder: "rgba(79, 70, 229, 0.22)",
  WidgetChartPrimary: "#4f46e5",
  WidgetChartSecondary: "#7c3aed",
  WidgetChartGrid: "rgba(15, 23, 42, 0.08)",

  // Swatches
  SwatchIndigo: "#6366f1",
  SwatchEmerald: "#10b981",
  SwatchCrimson: "#ef4444",
  SwatchOcean: "#3b82f6",
  SwatchViolet: "#a855f7",
  SwatchAmber: "#f59e0b",
  SwatchSlate: "#475569",
};

// Fixed colors preserve existing semantic scales, overlays and brand assets.
export const palettePrimitives = {
  "000000": "0 0 0",
  "000a7b": "0 10 123",
  "006ce4": "0 108 228",
  "047857": "4 120 87",
  "050507": "5 5 7",
  "050811": "5 8 17",
  "059669": "5 150 105",
  "09090b": "9 9 11",
  "090d16": "9 13 22",
  "0a0a0a": "10 10 10",
  "0b0f19": "11 15 25",
  "0b1120": "11 17 32",
  "0c0d10": "12 13 16",
  "0c0d12": "12 13 18",
  "0d0e15": "13 14 21",
  "0f0f15": "15 15 21",
  "0f172a": "15 23 42",
  "10a37f": "16 163 127",
  "10b981": "16 185 129",
  "111215": "17 18 21",
  "121316": "18 19 22",
  "12141a": "18 20 26",
  "13121c": "19 18 28",
  "172554": "23 37 84",
  "17422d": "23 66 45",
  "18181b": "24 24 27",
  "191923": "25 25 35",
  "192a4a": "25 42 74",
  "1a1a24": "26 26 36",
  "1a1c23": "26 28 35",
  "1d4ed8": "29 78 216",
  "1e1b4b": "30 27 75",
  "1e1e24": "30 30 36",
  "1e1e38": "30 30 56",
  "1e2025": "30 32 37",
  "1e2030": "30 32 48",
  "1e293b": "30 41 59",
  "1f1f2a": "31 31 42",
  "1f2127": "31 33 39",
  "1f573c": "31 87 60",
  "22242a": "34 36 42",
  "22c55e": "34 197 94",
  "233a64": "35 58 100",
  "252531": "37 37 49",
  "2563eb": "37 99 235",
  "261d47": "38 29 71",
  "2a3831": "42 56 49",
  "2b2b38": "43 43 56",
  "2f451f": "47 69 31",
  "30163b": "48 22 59",
  "33285c": "51 40 92",
  "334155": "51 65 85",
  "34d399": "52 211 153",
  "38bdf8": "56 189 248",
  "3b82f6": "59 130 246",
  "3d2020": "61 32 32",
  "3d5a27": "61 90 39",
  "3f37c9": "63 55 201",
  "3f3f46": "63 63 70",
  "40142e": "64 20 46",
  "42214e": "66 33 78",
  "475569": "71 85 105",
  "484751": "72 71 81",
  "4e2c2c": "78 44 44",
  "4f319c": "79 49 156",
  "4f46e5": "79 70 229",
  "531e3d": "83 30 61",
  "565f89": "86 95 137",
  "60a5fa": "96 165 250",
  "6344ef": "99 68 239",
  "6366f1": "99 102 241",
  "64748b": "100 116 139",
  "687670": "104 118 112",
  "6ee7b7": "110 231 183",
  "7073ff": "112 115 255",
  "76747f": "118 116 127",
  "7aa2f7": "122 162 247",
  "7c3aed": "124 58 237",
  "7f8af6": "127 138 246",
  "818cf8": "129 140 248",
  "84cc16": "132 204 22",
  "8a8d98": "138 141 152",
  "8a95ff": "138 149 255",
  "8b5cf6": "139 92 246",
  "8d98ff": "141 152 255",
  "9093ff": "144 147 255",
  "9333ea": "147 51 234",
  "93c5fd": "147 197 253",
  "94a39d": "148 163 157",
  "94a3b8": "148 163 184",
  "9699ff": "150 153 255",
  "9ece6a": "158 206 106",
  "9fa7ff": "159 167 255",
  "a21caf": "162 28 175",
  "a5b4fc": "165 180 252",
  "a6a9ff": "166 169 255",
  "a70138": "167 1 56",
  "a855f7": "168 85 247",
  "a88cfb": "168 140 251",
  "acaab5": "172 170 181",
  "bb9af7": "187 154 247",
  "c026d3": "192 38 211",
  "c084fc": "192 132 252",
  "c5c9db": "197 201 219",
  "cbd5e1": "203 213 225",
  "ccbaff": "204 186 255",
  "d73357": "215 51 87",
  "d8caff": "216 202 255",
  "d946ef": "217 70 239",
  "d97706": "217 119 6",
  "d9d9e6": "217 217 230",
  "dc2626": "220 38 38",
  "e0af68": "224 175 104",
  "e0e7ff": "224 231 255",
  "e2e8f0": "226 232 240",
  "e7e4f0": "231 228 240",
  "e879f9": "232 121 249",
  "eab308": "234 179 8",
  "ec4899": "236 72 153",
  "ecefef": "236 239 239",
  "ef4444": "239 68 68",
  "f1f5f9": "241 245 249",
  "f59e0b": "245 158 11",
  "f5f3ff": "245 243 255",
  "f87171": "248 113 113",
  "f8fafc": "248 250 252",
  "fbbf24": "251 191 36",
  "fca5a5": "252 165 165",
  "fcd34d": "252 211 77",
  "fde047": "253 224 71",
  "ff6e84": "255 110 132",
  "ffb2b9": "255 178 185",
  "ffffff": "255 255 255",
} as const;
