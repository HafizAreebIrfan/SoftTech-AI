export interface ApiUiPreferencesInput {
  isWidgetEnabled?: boolean;
  isMapViewEnabled?: boolean;
  uiConfig?: {
    uiEnabled?: boolean;
    mapEnabled?: boolean;
    uiType?: string;
    [key: string]: unknown;
  } | null;
}

const readFlag = (primary: unknown, legacy: unknown): boolean | undefined => {
  // An explicit opt-out wins when a legacy record contains conflicting flags.
  if (primary === false || legacy === false) return false;
  if (primary === true || legacy === true) return true;
  return undefined;
};

export const resolveApiUiPreferences = (
  input: ApiUiPreferencesInput = {},
  previous: ApiUiPreferencesInput = {},
) => {
  const isWidgetEnabled =
    readFlag(input.isWidgetEnabled, input.uiConfig?.uiEnabled) ??
    readFlag(previous.isWidgetEnabled, previous.uiConfig?.uiEnabled) ??
    true;
  const isMapViewEnabled =
    readFlag(input.isMapViewEnabled, input.uiConfig?.mapEnabled) ??
    readFlag(previous.isMapViewEnabled, previous.uiConfig?.mapEnabled) ??
    false;

  return {
    isWidgetEnabled,
    isMapViewEnabled,
    uiConfig: {
      ...previous.uiConfig,
      ...input.uiConfig,
      uiType: input.uiConfig?.uiType || previous.uiConfig?.uiType || "auto",
      uiEnabled: isWidgetEnabled,
      mapEnabled: isMapViewEnabled,
    },
  };
};
