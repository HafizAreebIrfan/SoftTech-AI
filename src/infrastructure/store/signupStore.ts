import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  SignupStore,
  ParamRow,
  ApiConnection,
} from "../../interfaces/auth/signup.interface";
import {
  saveCompanyApiDetails,
  analyzeSingleCompanyApi,
  saveCompanyUiSelection,
} from "../../adapters/api/authApi";
import { showToast } from "../../utils/toast";
import { resolveApiUiPreferences } from "../../utils/mcp/apiUiPreferences";
import {
  signupMultipartConfig,
  signupMultipartUrl,
} from "../../utils/mcp/signupMultipartConfig";
import type {
  ApisInformation,
  SignupResonse,
} from "../../domain/entities/CompanyRegister";
import {
  SignupApiConfigurationError,
  signupApiFailure,
} from "../../domain/company/signupApiConfigurationError";

export function trimSampleJson(jsonStr: string, maxLen = 8000): string {
  if (!jsonStr || typeof jsonStr !== "string") return jsonStr;
  if (jsonStr.length <= maxLen) return jsonStr;

  try {
    const parsed = JSON.parse(jsonStr);

    const truncateArrays = (obj: any, maxItems = 2): any => {
      if (Array.isArray(obj)) {
        return obj
          .slice(0, maxItems)
          .map((item) => truncateArrays(item, maxItems));
      }
      if (obj !== null && typeof obj === "object") {
        const result: Record<string, any> = {};
        for (const key of Object.keys(obj)) {
          result[key] = truncateArrays(obj[key], maxItems);
        }
        return result;
      }
      return obj;
    };

    const trimmed = truncateArrays(parsed, 2);
    return JSON.stringify(trimmed, null, 2);
  } catch (e) {
    return jsonStr.slice(0, maxLen);
  }
}

export const detectDefaultWidgetAndMapToggles = (
  api: Partial<ApiConnection>,
): { isWidgetEnabled: boolean; isMapViewEnabled: boolean } => {
  const method = String(api.apiMethod || "GET").toUpperCase();
  const name = String(api.apiName || "").toLowerCase();
  const endpoint = String(api.apiEndpoint || "").toLowerCase();

  // Helper / utility / auth / review / mutation / analytics APIs default to OFF:
  const isActionOrMutation = method !== "GET";
  const isProfileOrAuth =
    /user|profile|account|auth|me\b|login|signup/i.test(endpoint) ||
    /profile|account|current user|user profile/i.test(name);
  const isHelperOrUtility =
    /categor|option|filter|tag|brand|availab|rating|review|stat|analytic|report|spending/i.test(
      endpoint,
    ) ||
    /categor|option|filter|tag|brand|availab|rating|review|stat|analytic|report|spending/i.test(
      name,
    );

  // Major / Important APIs that should default to ON:
  // - Search, Listings, Catalog, Products, Cars, Rooms, Hotels, Packages, Locations, Single item detail
  const isMajorApi =
    !isActionOrMutation && !isProfileOrAuth && !isHelperOrUtility;

  // Map toggle defaults to true ONLY IF endpoint or name mentions map, location, branch, store, or geo
  const hasMapSignal =
    /location|map|branch|store|nearby|places|geo|coordinates/i.test(endpoint) ||
    /location|map|branch|store|nearby|places/i.test(name);

  return {
    isWidgetEnabled: isMajorApi,
    isMapViewEnabled: isMajorApi && hasMapSignal,
  };
};

export const parseJsonToRows = (
  jsonStr: string | undefined,
  defaultDynamic: boolean = true,
): ParamRow[] => {
  if (!jsonStr || (typeof jsonStr === "string" ? !jsonStr.trim() : false)) {
    return [
      {
        id: `row-${Date.now()}-0`,
        key: "",
        value: "",
        isDynamic: defaultDynamic,
      },
    ];
  }
  try {
    const parsed = JSON.parse(jsonStr);

    if (Array.isArray(parsed)) {
      if (parsed.length === 0) {
        return [
          {
            id: `row-${Date.now()}-0`,
            key: "",
            value: "",
            isDynamic: defaultDynamic,
          },
        ];
      }

      const rows: ParamRow[] = [];
      parsed.forEach((item, idx) => {
        let normalizedItem = item;
        if (typeof item === "string" && item.trim().startsWith("{")) {
          try {
            normalizedItem = JSON.parse(item);
          } catch {
            // Keep string if invalid
          }
        }

        if (
          typeof normalizedItem === "object" &&
          normalizedItem !== null &&
          !("key" in normalizedItem)
        ) {
          Object.entries(normalizedItem).forEach(([k, v], subIdx) => {
            rows.push({
              id: `row-${Date.now()}-${idx}-${subIdx}`,
              key: k,
              value:
                typeof v === "object" ? JSON.stringify(v) : String(v ?? ""),
              isDynamic: defaultDynamic,
            });
          });
        } else if (
          typeof normalizedItem === "object" &&
          normalizedItem !== null
        ) {
          const rawKey = String(
            normalizedItem.key ?? normalizedItem.name ?? "",
          );
          const rawVal = String(normalizedItem.value ?? "");
          const isDyn =
            normalizedItem.isDynamic !== undefined
              ? Boolean(normalizedItem.isDynamic)
              : defaultDynamic;

          // If this row contains a wrapped object (e.g. key === 'fields' | 'data' | 'payload' | 'body')
          // where value is a stringified JSON object, unwrap into individual rows!
          if (
            (rawKey === "fields" ||
              rawKey === "data" ||
              rawKey === "payload" ||
              rawKey === "body") &&
            rawVal.trim().startsWith("{")
          ) {
            try {
              let inner = JSON.parse(rawVal);
              if (inner && typeof inner === "object" && !Array.isArray(inner)) {
                if (
                  inner[rawKey] &&
                  typeof inner[rawKey] === "object" &&
                  !Array.isArray(inner[rawKey])
                ) {
                  inner = inner[rawKey];
                }
                const innerEntries = Object.entries(inner);
                if (innerEntries.length > 0) {
                  innerEntries.forEach(([ik, iv], sIdx) => {
                    rows.push({
                      id: `row-${Date.now()}-${idx}-${sIdx}`,
                      key: ik,
                      value:
                        typeof iv === "object"
                          ? JSON.stringify(iv)
                          : String(iv ?? ""),
                      isDynamic: isDyn,
                    });
                  });
                  return;
                }
              }
            } catch {
              // Fallback to normal row
            }
          }

          rows.push({
            id: `row-${Date.now()}-${idx}`,
            key: rawKey,
            value: rawVal,
            isDynamic: isDyn,
          });
        } else {
          rows.push({
            id: `row-${Date.now()}-${idx}`,
            key: `param_${idx + 1}`,
            value: String(normalizedItem ?? ""),
            isDynamic: defaultDynamic,
          });
        }
      });
      return rows.length > 0
        ? rows
        : [
            {
              id: `row-${Date.now()}-0`,
              key: "",
              value: "",
              isDynamic: defaultDynamic,
            },
          ];
    }

    if (typeof parsed === "object" && parsed !== null) {
      const entries = Object.entries(parsed);
      if (entries.length === 0) {
        return [
          {
            id: `row-${Date.now()}-0`,
            key: "",
            value: "",
            isDynamic: defaultDynamic,
          },
        ];
      }

      // If this is a single wrapper object (e.g. { "fields": { ... } } or { "data": { ... } }),
      // unwrap its properties into separate rows so fields are never merged into 1 key.
      if (
        entries.length === 1 &&
        typeof entries[0][1] === "object" &&
        entries[0][1] !== null &&
        !Array.isArray(entries[0][1])
      ) {
        const innerEntries = Object.entries(entries[0][1]);
        if (innerEntries.length > 0) {
          return innerEntries.map(([k, v], idx) => ({
            id: `row-${Date.now()}-${idx}`,
            key: k,
            value: typeof v === "object" ? JSON.stringify(v) : String(v ?? ""),
            isDynamic: defaultDynamic,
          }));
        }
      }

      return entries.map(([k, v], idx) => {
        const valStr =
          typeof v === "object" ? JSON.stringify(v) : String(v ?? "");
        return {
          id: `row-${Date.now()}-${idx}`,
          key: k,
          value: valStr,
          isDynamic: defaultDynamic,
        };
      });
    }
  } catch (e) {
    // Ignore invalid JSON while user is typing
  }
  return [
    {
      id: `row-${Date.now()}-0`,
      key: "",
      value: "",
      isDynamic: defaultDynamic,
    },
  ];
};

export const rowsToJsonStr = (
  rows: ParamRow[],
  showDynamicToggle: boolean = true,
): string => {
  const validRows = rows.filter((r) => r.key.trim() !== "");
  if (!showDynamicToggle) {
    const obj: Record<string, any> = {};
    validRows.forEach((row) => {
      obj[row.key.trim()] = row.value.trim();
    });
    return JSON.stringify(obj, null, 2);
  }

  const arr = validRows.map((row) => ({
    key: row.key.trim(),
    value: row.value.trim(),
    isDynamic: Boolean(row.isDynamic),
  }));
  return JSON.stringify(arr, null, 2);
};

export const truncateSampleResponse = (
  jsonStr: string | undefined,
  maxChars: number = 8000,
): string => {
  if (!jsonStr) return "";
  const str =
    typeof jsonStr === "string"
      ? jsonStr.trim()
      : typeof jsonStr === "object"
        ? JSON.stringify(jsonStr)
        : String(jsonStr).trim();
  if (!str) return "";
  if (str.length <= maxChars) return str;

  try {
    const parsed = JSON.parse(jsonStr);
    if (Array.isArray(parsed)) {
      const sample = parsed.slice(0, 3);
      return JSON.stringify(sample, null, 2);
    } else if (typeof parsed === "object" && parsed !== null) {
      const sampleObj: Record<string, any> = {};
      Object.entries(parsed).forEach(([k, v]) => {
        if (Array.isArray(v)) {
          sampleObj[k] = v.slice(0, 3);
        } else {
          sampleObj[k] = v;
        }
      });
      const str = JSON.stringify(sampleObj, null, 2);
      return str.length > maxChars ? str.substring(0, maxChars) : str;
    }
  } catch {
    // Ignore non-json
  }
  return jsonStr.substring(0, maxChars);
};

/**
 * Generic API-shape suggestion templates. Keyed off the HTTP method plus verb
 * hints in the API name only — never off company or industry names.
 */
export const getSuggestionTemplate = (
  apiName: string,
  method: string,
): Record<string, any> => {
  const n = (apiName || "").toLowerCase();
  const m = (method || "GET").toUpperCase();

  if (m === "GET") {
    if (n.includes("search") || n.includes("find") || n.includes("query")) {
      return { query: "", limit: 20, page: 1 };
    }
    if (n.includes("list") || n.includes("all") || n.includes("get")) {
      return { search: "", sortBy: "", limit: 20, page: 1 };
    }
    return { id: "" };
  }

  if (m === "PUT" || m === "PATCH") {
    return { id: "", status: "", notes: "" };
  }
  if (m === "DELETE") {
    return { id: "" };
  }
  // POST / create-style writes
  return { title: "", description: "" };
};

export const generateMockForApi = (
  api: Partial<ApiConnection>,
  idx: number = 0,
): string => {
  const method = (api.apiMethod || "GET").toUpperCase();
  const name = (api.apiName || "").toLowerCase();
  const endpoint = (api.apiEndpoint || "").toLowerCase();

  // 1. Non-GET methods (Mutations)
  if (method === "POST") {
    if (name.includes("issue") || endpoint.includes("issue")) {
      return JSON.stringify(
        {
          id: `${10000 + idx + 1}`,
          key: `PROJECT-${idx + 1}`,
          self: api.apiEndpoint || "https://api.example.com/rest/api/3/issue",
          status: "created",
          message: "Issue created successfully",
        },
        null,
        2,
      );
    }
    if (name.includes("comment")) {
      return JSON.stringify(
        {
          id: `comment_${100 + idx}`,
          body: "Comment created successfully",
          created: new Date().toISOString(),
        },
        null,
        2,
      );
    }
    if (name.includes("attachment") || name.includes("upload")) {
      return JSON.stringify(
        [
          {
            id: `att_${100 + idx}`,
            filename: "attachment.png",
            size: 1024,
            mimeType: "image/png",
            created: new Date().toISOString(),
          },
        ],
        null,
        2,
      );
    }
    if (name.includes("search") || endpoint.includes("search")) {
      return JSON.stringify(
        {
          total: 1,
          issues: [
            {
              id: `${10000 + idx + 1}`,
              key: `PROJECT-${idx + 1}`,
              fields: {
                summary: "Sample matched task",
                status: { name: "In Progress" },
                priority: { name: "High" },
              },
            },
          ],
        },
        null,
        2,
      );
    }
    return JSON.stringify(
      {
        id: `res_${10000 + idx + 1}`,
        success: true,
        status: "created",
        message: `${api.apiName || "Resource"} created successfully`,
        createdAt: new Date().toISOString(),
      },
      null,
      2,
    );
  }

  if (method === "PUT" || method === "PATCH") {
    return JSON.stringify(
      {
        success: true,
        status: "updated",
        message: `${api.apiName || "Resource"} updated successfully`,
        updatedAt: new Date().toISOString(),
      },
      null,
      2,
    );
  }

  if (method === "DELETE") {
    return JSON.stringify(
      {
        success: true,
        status: "deleted",
        message: `${api.apiName || "Resource"} deleted successfully`,
      },
      null,
      2,
    );
  }

  // 2. GET methods: Context-aware mock payloads
  if (
    name.includes("user") ||
    endpoint.includes("user") ||
    name.includes("myself") ||
    endpoint.includes("myself")
  ) {
    return JSON.stringify(
      {
        accountId: `usr_${100 + idx}`,
        displayName: "John Doe",
        emailAddress: "john.doe@example.com",
        active: true,
        timeZone: "America/New_York",
      },
      null,
      2,
    );
  }

  if (name.includes("project") || endpoint.includes("project")) {
    return JSON.stringify(
      [
        {
          id: `proj_${idx + 1}`,
          key: "PROJ",
          name: "Core Project",
          projectTypeKey: "software",
        },
      ],
      null,
      2,
    );
  }

  if (name.includes("comment") || endpoint.includes("comment")) {
    return JSON.stringify(
      {
        total: 1,
        comments: [
          {
            id: `comm_${idx + 1}`,
            author: { displayName: "Demo User" },
            body: "Sample discussion comment",
            created: new Date().toISOString(),
          },
        ],
      },
      null,
      2,
    );
  }

  if (name.includes("transition") || endpoint.includes("transition")) {
    return JSON.stringify(
      {
        transitions: [
          { id: "11", name: "To Do" },
          { id: "21", name: "In Progress" },
          { id: "31", name: "Done" },
        ],
      },
      null,
      2,
    );
  }

  if (name.includes("field") || endpoint.includes("field")) {
    return JSON.stringify(
      [
        { id: "summary", name: "Summary", custom: false },
        { id: "description", name: "Description", custom: false },
        { id: "customfield_10010", name: "Sprint", custom: true },
      ],
      null,
      2,
    );
  }

  if (name.includes("worklog") || endpoint.includes("worklog")) {
    return JSON.stringify(
      {
        total: 1,
        worklogs: [
          {
            id: `wl_${idx + 1}`,
            timeSpent: "2h 30m",
            timeSpentSeconds: 9000,
            started: new Date().toISOString(),
          },
        ],
      },
      null,
      2,
    );
  }

  const cleanName = (api.apiName || "item")
    .replace(/^get\s*/i, "")
    .replace(/\s+/g, "_")
    .toLowerCase();
  const pluralName = cleanName.endsWith("s") ? cleanName : `${cleanName}s`;

  return JSON.stringify(
    {
      total: 1,
      page: 1,
      pageSize: 20,
      [pluralName]: [
        {
          id: `${1000 + idx + 1}`,
          key: `REC-${idx + 1}`,
          title: api.apiName || "Sample Record",
          name: api.apiName || "Sample Record",
          status: "Active",
          createdAt: new Date().toISOString(),
        },
      ],
    },
    null,
    2,
  );
};

let autoSaveTimer: ReturnType<typeof setTimeout> | undefined;
let stepThreeAutoSaveTimer: ReturnType<typeof setTimeout> | undefined;
const pendingApiSaves = new Map<string, Promise<SignupResonse>>();
const pendingUiSaves = new Map<string, Promise<unknown>>();

function persistSignupApis(draft: SignupStore, apis: ApisInformation[]) {
  const { companyId, authStrategy } = draft;
  if (!companyId)
    throw new Error("Sign in to the workspace before saving APIs.");
  const previous = pendingApiSaves.get(companyId);
  const save = async () => {
    if (previous) await previous.catch(() => {});
    if (
      useSignupStore.getState().companyId !== companyId ||
      useSignupStore.getState().apisList !== draft.apisList
    ) {
      throw new Error(
        "The API draft changed. Save the current configuration again.",
      );
    }
    const response = await saveCompanyApiDetails(companyId, {
      apis,
      authStrategy,
    });
    if (
      !response?.success ||
      response.data?._id !== companyId ||
      !Array.isArray(response.data.apis)
    ) {
      throw new Error(
        response?.message ||
          "The saved API configuration could not be verified.",
      );
    }
    return response.data;
  };
  const current = save();
  pendingApiSaves.set(companyId, current);
  return current.finally(() => {
    if (pendingApiSaves.get(companyId) === current)
      pendingApiSaves.delete(companyId);
  });
}

function buildSignupApiPayload(
  apis: ApiConnection[],
  tests: SignupStore["apiTestStates"],
): ApisInformation[] {
  const invalid = apis.flatMap((api, apiIndex) => {
    if (!api.apiName.trim())
      return [{ apiIndex, message: "Enter an API name." }];
    try {
      signupMultipartUrl(api.apiEndpoint);
    } catch {
      return [
        {
          apiIndex,
          message:
            "Enter a complete HTTPS endpoint without credentials or a fragment.",
        },
      ];
    }
    return [];
  });
  if (!apis.length || invalid.length)
    throw new SignupApiConfigurationError(
      "Review the API configuration before continuing.",
      invalid,
    );
  return apis.map((api, apiIndex) => {
    const url = new URL(api.apiEndpoint);
    const multipart = api.bodyMode === "multipart";
    const isBodyMethod = ["POST", "PUT", "PATCH"].includes(api.apiMethod);
    const rows = (value: string | undefined, dynamic: boolean) =>
      parseJsonToRows(value, dynamic)
        .filter((row) => row.key.trim())
        .map((row) => ({
          key: row.key.trim(),
          value: row.value.trim(),
          isDynamic: row.isDynamic,
        }));
    let settings: ReturnType<typeof signupMultipartConfig> | undefined;
    try {
      settings = multipart ? signupMultipartConfig(api, url) : undefined;
    } catch {
      const message = isBodyMethod
        ? "Check the Form data fields and request parameters."
        : "Form data requires POST, PUT or PATCH.";
      throw new SignupApiConfigurationError(
        "Review the API configuration before continuing.",
        [{ apiIndex, message }],
      );
    }
    const headers =
      settings?.headers ??
      rows(api.apiHeaders, false).map(({ key, value }) => ({
        key,
        value: value || undefined,
        isDynamic: false,
      }));
    const basic = ["Basic Auth", "basic"].includes(api.apiAuthType);
    const hasCreds =
      api.basicUsername || api.basicPassword
        ? `${api.basicUsername || ""}:${api.basicPassword || ""}`
        : api.apiCredentials;
    if (
      basic &&
      hasCreds &&
      !headers.some(
        (header) => /^authorization$/i.test(header.key) && header.value,
      )
    ) {
      let value: string;
      try {
        value = /^Basic\s/i.test(hasCreds)
          ? hasCreds
          : `Basic ${btoa(hasCreds)}`;
      } catch {
        throw new SignupApiConfigurationError(
          "Review the API credentials before continuing.",
          [
            {
              apiIndex,
              message: "The Basic credentials contain unsupported characters.",
            },
          ],
        );
      }
      const index = headers.findIndex((header) =>
        /^authorization$/i.test(header.key),
      );
      if (index >= 0)
        headers[index] = { key: "Authorization", value, isDynamic: false };
      else headers.push({ key: "Authorization", value, isDynamic: false });
    }
    const userOAuth =
      api.apiAuthType === "User OAuth" ||
      Boolean((api as { isUserOAuth?: boolean }).isUserOAuth);
    const oauth =
      userOAuth || api.apiAuthType === "OAuth 2.0"
        ? {
            tokenUrl: api.oauthTokenUrl,
            clientId: api.oauthClientId,
            clientSecret: api.apiCredentials || undefined,
            flow: userOAuth ? "authorization_code" : "client_credentials",
            ...(userOAuth && { authorizationUrl: api.oauthAuthorizationUrl }),
          }
        : undefined;
    const authType = userOAuth
      ? "oauth_user"
      : basic
        ? "basic"
        : api.apiAuthType;
    const schema = api.apiSchema || api.schema || tests[api.id]?.apiSchema;
    const mobileLink =
      (api as { mobileDeepLinkUrl?: string }).mobileDeepLinkUrl ||
      api.mobileDeepLink ||
      undefined;
    return {
      id: api.id,
      ...(api.mcpToolName && { mcpToolName: api.mcpToolName }),
      ...(api.bodyMode !== undefined && { bodyMode: api.bodyMode }),
      name: api.apiName,
      method: api.apiMethod,
      baseUrl: url.origin,
      endpoint: url.pathname + url.search,
      authType,
      authtype: authType,
      requiresAuth: userOAuth,
      ...(api.apiAuthType === "Bearer Token" && {
        bearerToken: api.apiCredentials || undefined,
      }),
      ...(api.apiAuthType === "API Key" && {
        apiKey: api.apiCredentials || undefined,
        authHeader: api.apiAuthHeader || undefined,
      }),
      ...(oauth && {
        oauth,
        oauthTokenUrl: oauth.tokenUrl,
        oauthClientId: oauth.clientId,
        oauthClientSecret: oauth.clientSecret,
      }),
      params: multipart ? [] : rows(api.apiQueryParams, true),
      body: !multipart && isBodyMethod ? rows(api.apiRequestBody, true) : [],
      ...settings,
      headers,
      sampleResponse:
        tests[api.id]?.sampleResponse ||
        api.sampleResponse ||
        (api as any).sampleresponse ||
        "",
      testedonregister: !multipart && tests[api.id]?.status === "success",
      platformType: api.platformType || "web",
      audience: api.audience || "customer",
      isCheckout: Boolean(
        api.isCheckoutApi || (api as { isCheckout?: boolean }).isCheckout,
      ),
      webCheckoutUrl:
        api.webCheckoutUrl || api.apiCheckoutTemplate || undefined,
      mobileDeepLink: mobileLink,
      mobileDeepLinkUrl: mobileLink,
      isRealtimeApi: Boolean(api.isRealtimeApi),
      streamUrl: api.streamUrl || undefined,
      apiSchema: schema,
      schema,
      mcpDescription: api.mcpDescription || undefined,
      ...resolveApiUiPreferences(api),
    };
  });
}

export const useSignupStore = create<SignupStore>()(
  persist(
    (set, get): SignupStore => ({
      companyId: null,
      stepOneData: {
        companyName: "",
        adminEmail: "",
        password: "",
        subdomain: "",
        targetPlatform: "web",
      },
      lastSavedStepOneData: null,
      apisList: [
        // {
        //   id: "1",
        //   apiName: "Default API",
        //   apiEndpoint: "https://api.example.com/data",
        //   apiMethod: "GET",
        //   audience: "customer",
        //   apiAuthType: "No Auth",
        //   apiCredentials: "",
        //   apiQueryParams: "",
        //   apiCheckoutTemplate: "",
        //   apiAuthHeader: "",
        //   oauthTokenUrl: "",
        //   oauthClientId: "",
        //   apiHeaders: "",
        //   isRealtimeApi: false,
        //   streamUrl: "",
        // },
      ],
      selectedLayout: "auto",
      selectedThemeColor: "#6366f1",
      selectedAudienceDefault: "customer",
      apiTestStates: {},
      saveStatus: "idle",
      apiSaveFailure: null,
      isStepTwoPending: false,
      isSignupOnboardingDone: false,
      signupOnboardingStep: 1,

      setSignupOnboardingDone: (isSignupOnboardingDone: boolean) =>
        set({ isSignupOnboardingDone }),
      setSignupOnboardingStep: (signupOnboardingStep: number) =>
        set({ signupOnboardingStep }),

      setSelectedThemeColor: (selectedThemeColor: string) => {
        set({ selectedThemeColor });
        get().triggerStepThreeAutoSave();
      },

      setSelectedAudienceDefault: (
        selectedAudienceDefault: "customer" | "admin",
      ) => {
        set({ selectedAudienceDefault });
        get().triggerStepThreeAutoSave();
      },

      setSelectedLayout: (layout) => {
        set({ selectedLayout: layout });
        get().triggerStepThreeAutoSave();
      },

      triggerStepThreeAutoSave: () => {
        const {
          companyId,
          selectedLayout,
          selectedThemeColor,
          selectedAudienceDefault,
        } = get();
        clearTimeout(stepThreeAutoSaveTimer);
        if (!companyId) return;

        stepThreeAutoSaveTimer = setTimeout(() => {
          if (get().companyId !== companyId) return;
          const previous = pendingUiSaves.get(companyId);
          const save = async () => {
            if (previous) await previous.catch(() => {});
            if (get().companyId !== companyId) return;
            await saveCompanyUiSelection(companyId, {
              layout: selectedLayout || "auto",
              themeColor: selectedThemeColor || "#6366f1",
              audienceDefault: selectedAudienceDefault || "customer",
            });
          };
          const current = save();
          pendingUiSaves.set(companyId, current);
          void current
            .catch(() =>
              showToast(
                "Widget preferences could not be saved yet.",
                "warning",
              ),
            )
            .finally(() => {
              if (pendingUiSaves.get(companyId) === current)
                pendingUiSaves.delete(companyId);
            });
        }, 800);
      },

      syncFromUser: (user: any) => {
        if (!user) return;
        const newCompanyId = user.id || user._id || "";
        set((state) => {
          const shouldUpdateApis =
            (newCompanyId && newCompanyId !== state.companyId) ||
            !state.apisList ||
            state.apisList.length === 0 ||
            (state.apisList.length === 1 && !state.apisList[0].apiName?.trim());

          let mappedApis = state.apisList;
          if (
            shouldUpdateApis &&
            Array.isArray(user.apis) &&
            user.apis.length > 0
          ) {
            mappedApis = user.apis.map((api: any, index: number) => {
              let endpointStr = "";
              if (api.baseUrl && api.endpoint) {
                endpointStr = `${api.baseUrl}${api.endpoint}`;
              } else if (api.endpoint) {
                endpointStr = api.endpoint;
              }

              return {
                id: api.id || api._id || `api-${index + 1}`,
                mcpToolName: api.mcpToolName,
                apiName: api.name || "",
                apiMethod: api.method || "GET",
                apiEndpoint: endpointStr,
                apiAuthType: api.authType || "No Auth",
                apiCredentials: "",
                apiAuthHeader: api.authHeader || "",
                hasApiKey: Boolean(api.hasApiKey),
                hasBearerToken: Boolean(api.hasBearerToken),
                hasOAuthSecret: Boolean(api.hasOAuthSecret),
                hasBasicCredentials: Boolean(api.hasBasicCredentials),
                oauthTokenUrl: api.oauth?.tokenUrl || api.oauthTokenUrl || "",
                oauthClientId: api.oauth?.clientId || api.oauthClientId || "",
                oauthAuthorizationUrl:
                  api.oauth?.authorizationUrl ||
                  api.oauthAuthorizationUrl ||
                  "",
                apiQueryParams: Array.isArray(api.params)
                  ? JSON.stringify(api.params)
                  : api.params || "",
                apiHeaders: Array.isArray(api.headers)
                  ? JSON.stringify(api.headers)
                  : api.headers || "",
                bodyMode: api.bodyMode,
                apiRequestBody: Array.isArray(api.body)
                  ? JSON.stringify(api.body)
                  : api.body || "",
                sampleResponse: api.sampleResponse || api.sampleresponse || "",
                ...resolveApiUiPreferences(api),
                platformType: api.platformType || "web",
                audience: api.audience || "customer",
                mcpDescription: api.mcpDescription || "",
              };
            });
          }

          return {
            companyId: newCompanyId || state.companyId,
            stepOneData: {
              ...state.stepOneData,
              companyName:
                user.companyName || user.name || state.stepOneData.companyName,
              adminEmail: user.email || state.stepOneData.adminEmail,
              subdomain: user.mcpSlug || state.stepOneData.subdomain,
            },
            signupOnboardingStep:
              typeof user.signupOnboardingStep === "number"
                ? user.signupOnboardingStep
                : state.signupOnboardingStep,
            isSignupOnboardingDone: Boolean(user.isSignupOnboardingDone),
            selectedLayout: user.uiPreference?.layout || state.selectedLayout,
            selectedThemeColor:
              user.uiPreference?.themeColor || state.selectedThemeColor,
            selectedAudienceDefault:
              user.uiPreference?.audienceDefault ||
              state.selectedAudienceDefault,
            apisList: mappedApis,
          };
        });
      },

      setCompanyId: (companyId) => set({ companyId }),
      setStepOneData: (data) =>
        set((state) => ({
          stepOneData: { ...state.stepOneData, ...data },
        })),
      setLastSavedStepOneData: (lastSavedStepOneData) =>
        set({ lastSavedStepOneData }),
      setApisList: (apis) =>
        set((state) => ({
          apisList: typeof apis === "function" ? apis(state.apisList) : apis,
          apiSaveFailure: null,
        })),
      updateApiField: (id, field, value) => {
        set((state) => {
          const current = state.apisList.find((api) => api.id === id);
          const changedUpload =
            current &&
            current[field] !== value &&
            (current.bodyMode === "multipart" ||
              (field === "bodyMode" && value === "multipart")) &&
            [
              "bodyMode",
              "apiMethod",
              "apiEndpoint",
              "apiRequestBody",
              "apiQueryParams",
              "apiHeaders",
              "apiAuthType",
              "apiCredentials",
              "apiAuthHeader",
              "oauthTokenUrl",
              "oauthClientId",
              "basicUsername",
              "basicPassword",
            ].includes(field);
          const tests = { ...state.apiTestStates };
          if (changedUpload) delete tests[id];
          return {
            ...(changedUpload && { apiTestStates: tests }),
            apisList: state.apisList.map((api) =>
              api.id === id
                ? {
                    ...api,
                    [field]: value,
                    ...(changedUpload && {
                      isTested: false,
                      isAnalyzed: false,
                    }),
                    ...(field === "isWidgetEnabled" ||
                    field === "isMapViewEnabled"
                      ? resolveApiUiPreferences({ [field]: value }, api)
                      : {}),
                  }
                : api,
            ),
          };
        });
        get().triggerAutoSave();
      },
      handleAddApi: () =>
        set((state) => ({
          apisList: [
            ...state.apisList,
            {
              id: `api-${Date.now()}`,
              apiName: "",
              apiMethod: "GET",
              apiEndpoint: "",
              apiAuthType: "No Auth",
              apiCredentials: "",
              apiQueryParams: "",
              apiCheckoutTemplate: "",
              apiAuthHeader: "",
              oauthTokenUrl: "",
              oauthClientId: "",
              apiHeaders: "",
              isRealtimeApi: false,
              streamUrl: "",
              isWidgetEnabled: true,
              isMapViewEnabled: false,
            },
          ],
        })),
      handleDeleteApi: (id, index) =>
        set((state) => ({
          apisList:
            state.apisList.length > 1
              ? state.apisList.filter((api, i) =>
                  index === undefined ? api.id !== id : i !== index,
                )
              : state.apisList,
          apiSaveFailure: null,
          saveStatus: "idle",
        })),
      clearStepOneData: () =>
        set({
          stepOneData: {
            companyName: "",
            adminEmail: "",
            password: "",
            subdomain: "",
            targetPlatform: "web",
          },
          lastSavedStepOneData: null,
        }),
      clearSignupProgress: () =>
        set({
          companyId: null,
          lastSavedStepOneData: null,
          stepOneData: {
            companyName: "",
            adminEmail: "",
            password: "",
            subdomain: "",
            targetPlatform: "web",
          },
          apisList: [
            {
              id: "api-1",
              apiName: "",
              apiMethod: "GET",
              apiEndpoint: "",
              apiAuthType: "No Auth",
              apiCredentials: "",
              apiQueryParams: "",
              apiCheckoutTemplate: "",
              apiAuthHeader: "",
              oauthTokenUrl: "",
              oauthClientId: "",
              apiHeaders: "",
              isRealtimeApi: false,
              streamUrl: "",
            },
          ],
          selectedLayout: "auto",
          selectedThemeColor: "#6366f1",
          selectedAudienceDefault: "customer",
          apiTestStates: {},
          saveStatus: "idle",
          apiSaveFailure: null,
          isStepTwoPending: false,
        }),

      clearApiTestLogs: (apiId) =>
        set((state) => {
          const next = { ...state.apiTestStates };
          delete next[apiId];
          return { apiTestStates: next };
        }),

      clearAllApiTestLogs: () => set({ apiTestStates: {} }),

      autoGenerateAllMockSamples: () => {
        const { apisList } = get();
        if (!apisList || apisList.length === 0) {
          showToast("No APIs available to generate samples for.", "warning");
          return;
        }

        let generatedCount = 0;
        const updatedApis = apisList.map((api, idx) => {
          if (api.bodyMode === "multipart") return api;
          const rawSample = api.sampleResponse || (api as any).sampleresponse;
          if (
            rawSample &&
            typeof rawSample === "string" &&
            rawSample.trim().length > 2 &&
            api.isTested
          ) {
            return api;
          }

          const mockJson =
            rawSample &&
            typeof rawSample === "string" &&
            rawSample.trim().length > 2
              ? rawSample
              : generateMockForApi(api, idx);

          generatedCount++;
          return {
            ...api,
            sampleResponse: mockJson,
            isTested: true,
            isAnalyzed: true,
          };
        });

        const updatedStates = { ...get().apiTestStates };
        updatedApis.forEach((api) => {
          if (api.bodyMode === "multipart") return;
          updatedStates[api.id] = {
            status: "success",
            sampleResponse: api.sampleResponse,
            logs: `[${new Date().toLocaleTimeString()}] ✓ Mock sample response ready (${api.apiMethod}). Ready for AI schema processing.\n`,
          };
        });

        set({ apisList: updatedApis, apiTestStates: updatedStates });
        get().triggerAutoSave();
        showToast(
          generatedCount > 0
            ? `⚡ Auto-generated sample responses for ${generatedCount} API${generatedCount > 1 ? "s" : ""}!`
            : "No additional Raw (JSON) response samples were needed. Form data uploads are tested separately.",
          generatedCount > 0 ? "success" : "info",
        );
      },

      saveApiConfiguration: async (options) => {
        const draft = get();
        clearTimeout(autoSaveTimer);
        set({ saveStatus: "saving" });
        const isCurrent = () =>
          get().companyId === draft.companyId &&
          get().apisList === draft.apisList;
        try {
          if (options?.forProvisioning && draft.companyId) {
            clearTimeout(stepThreeAutoSaveTimer);
            await pendingUiSaves.get(draft.companyId)?.catch(() => {});
          }
          const saved = await persistSignupApis(
            draft,
            buildSignupApiPayload(draft.apisList, draft.apiTestStates),
          );
          if (!isCurrent())
            throw new Error(
              "The API draft changed while saving. Save the current configuration again.",
            );
          set({ saveStatus: "saved", apiSaveFailure: null });
          return saved;
        } catch (error) {
          if (isCurrent()) {
            const message =
              error instanceof Error &&
              /\b(?:401|403)\b|unauthori[sz]ed|authentication required/i.test(
                error.message,
              )
                ? "Sign in to this workspace again. Your API draft is still in this browser."
                : "The API configuration could not be saved. Review the draft and try again.";
            set({
              saveStatus: "error",
              apiSaveFailure: signupApiFailure(
                error,
                draft.apisList.length,
                message,
              ),
            });
          }
          throw error;
        }
      },

      prepareMultipartTest: async (apiId) => {
        const { companyId, apisList, isStepTwoPending } = get();
        if (!companyId)
          throw new Error("Sign in to the workspace before testing.");
        if (isStepTwoPending)
          throw new Error("Wait for the API configuration to finish saving.");
        if (
          !apisList.some(
            (api) => api.id === apiId && api.bodyMode === "multipart",
          )
        ) {
          throw new Error("Choose a Form data API to test.");
        }
        const saved = await get().saveApiConfiguration();
        if (
          !Number.isFinite(Date.parse(saved.updatedAt)) ||
          saved.apis?.filter(
            (api) => api.id === apiId && api.bodyMode === "multipart",
          ).length !== 1
        ) {
          throw new Error(
            "The saved upload configuration could not be verified. No file was sent.",
          );
        }
        return { companyId, apiId, expectedUpdatedAt: saved.updatedAt };
      },

      handleTestApi: async (api) => {
        if (api.bodyMode === "multipart") {
          showToast(
            "Save the API and use MCP simulation to choose a file and test this request.",
            "warning",
          );
          return;
        }
        const apiId = api.id;
        if (!api.apiEndpoint || api.apiEndpoint === "https://") {
          showToast("Please enter a valid API URL first.", "error");
          return;
        }

        set((state) => ({
          apiTestStates: {
            ...state.apiTestStates,
            [apiId]: {
              status: "loading",
              logs: `[${new Date().toLocaleTimeString()}] Testing connection to ${api.apiEndpoint}...\nMethod: ${api.apiMethod}\nAuth Type: ${api.apiAuthType}\n`,
            },
          },
        }));

        try {
          const headers: Record<string, string> = {
            "Content-Type": "application/json",
          };

          if (api.apiAuthType === "Bearer Token" && api.apiCredentials) {
            headers["Authorization"] = `Bearer ${api.apiCredentials}`;
          } else if (api.apiAuthType === "API Key" && api.apiCredentials) {
            headers[api.apiAuthHeader || "X-API-Key"] = api.apiCredentials;
          }

          if (api.apiHeaders) {
            try {
              const customHeaders = JSON.parse(api.apiHeaders);
              Object.assign(headers, customHeaders);
            } catch {
              const lines = api.apiHeaders.split("\n");
              lines.forEach((line) => {
                const parts = line.split(":");
                if (parts.length >= 2) {
                  headers[parts[0].trim()] = parts.slice(1).join(":").trim();
                }
              });
            }
          }

          const options: RequestInit = {
            method: api.apiMethod,
            headers,
          };

          let paramsObj: Record<string, any> = {};
          if (api.apiQueryParams) {
            try {
              const trimmed = api.apiQueryParams.trim();
              if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
                const parsed = JSON.parse(trimmed);
                if (Array.isArray(parsed)) {
                  parsed.forEach((item: any) => {
                    if (item && item.key) {
                      paramsObj[item.key] = item.value;
                    }
                  });
                } else if (typeof parsed === "object" && parsed !== null) {
                  paramsObj = parsed;
                }
              } else {
                const pairs = trimmed.split(/[\n&]/);
                pairs.forEach((pair) => {
                  const idx = pair.indexOf(":");
                  if (idx !== -1) {
                    const k = pair.substring(0, idx).trim();
                    const v = pair.substring(idx + 1).trim();
                    if (k) paramsObj[k] = v;
                  } else {
                    const eqIdx = pair.indexOf("=");
                    if (eqIdx !== -1) {
                      const k = pair.substring(0, eqIdx).trim();
                      const v = pair.substring(eqIdx + 1).trim();
                      if (k) paramsObj[k] = v;
                    }
                  }
                });
              }
            } catch (e) {
              // Ignore
            }
          }

          if (api.apiMethod !== "GET" && api.apiMethod !== "DELETE") {
            options.body = JSON.stringify(paramsObj);
          }

          let testUrl = api.apiEndpoint;

          // Replace explicit path parameters from paramsObj if provided
          Object.entries(paramsObj).forEach(([k, v]) => {
            if (v !== undefined && v !== null && String(v).trim()) {
              const valStr = String(v).trim();
              testUrl = testUrl
                .replace(new RegExp(`:${k}\\b`, "gi"), valStr)
                .replace(new RegExp(`\\{${k}\\}`, "gi"), valStr);
            }
          });

          // Fallback sample ID for live testing if path parameter placeholders (:id, {id}, :cartId, {cartId}, etc.) remain unreplaced
          const sampleTestId =
            paramsObj.id ||
            paramsObj.cartId ||
            paramsObj.productId ||
            paramsObj.itemId ||
            "1";
          testUrl = testUrl
            .replace(/:id\b/gi, String(sampleTestId))
            .replace(/\{id\}/gi, String(sampleTestId))
            .replace(/:cartid\b/gi, String(sampleTestId))
            .replace(/\{cartid\}/gi, String(sampleTestId))
            .replace(/:productid\b/gi, String(sampleTestId))
            .replace(/\{productid\}/gi, String(sampleTestId));

          if (
            (api.apiMethod === "GET" || api.apiMethod === "DELETE") &&
            api.apiQueryParams
          ) {
            try {
              let rawUrl = testUrl;
              const hasProtocol =
                rawUrl.startsWith("http://") || rawUrl.startsWith("https://");
              if (!hasProtocol) {
                rawUrl = "https://" + rawUrl;
              }
              const urlObj = new URL(rawUrl);

              Object.entries(paramsObj).forEach(([k, v]) => {
                if (
                  v !== undefined &&
                  v !== null &&
                  !api.apiEndpoint.includes(`:${k}`)
                ) {
                  urlObj.searchParams.set(k, String(v));
                }
              });

              testUrl = hasProtocol
                ? urlObj.toString()
                : urlObj.toString().replace("https://", "");
            } catch (e) {
              // Fallback
            }
          }

          const start = performance.now();
          const fetchUrl =
            testUrl.startsWith("http://") || testUrl.startsWith("https://")
              ? testUrl
              : `https://${testUrl}`;
          const response = await fetch(fetchUrl, options);
          const duration = (performance.now() - start).toFixed(0);

          const responseText = await response.text();
          let parsedJson: any = null;
          try {
            parsedJson = JSON.parse(responseText);
          } catch {
            parsedJson = responseText;
          }

          const formattedJson =
            typeof parsedJson === "object"
              ? JSON.stringify(parsedJson, null, 2)
              : parsedJson;

          let recommendationLogs = "";
          try {
            const urlObj = new URL(api.apiEndpoint);
            const urlParams = Array.from(urlObj.searchParams.keys());
            if (urlParams.length > 0) {
              recommendationLogs += `\n💡 RECOMMENDATION: We detected these query parameters in your URL: [${urlParams.join(", ")}].\nYou can specify them in the 'Query Parameters' field so our AI can dynamically control them.\n`;
            }
          } catch {
            // Ignore if endpoint is not a fully valid URL string
          }

          if (response.status === 401 || response.status === 403) {
            recommendationLogs += `\n⚠️ WARNING: Status ${response.status} (Unauthorized/Forbidden).\nIt appears this API requires authentication (e.g. Bearer Token, API Key, Client Credentials or Custom Headers).\nPlease select an 'Auth Type' or add the required headers to authenticate successfully.\n`;
          } else if (response.status === 405) {
            recommendationLogs += `\n⚠️ WARNING: Status 405 (Method Not Allowed).\nVerify if you should use another HTTP method (e.g. GET vs POST).\n`;
          } else if (
            response.ok &&
            Array.isArray(parsedJson) &&
            parsedJson.length === 0
          ) {
            recommendationLogs += `\n💡 TIP: The API returned an empty list. If this API requires filter parameters (like status or search query) to return data, make sure they are set.\n`;
          }

          set((state) => ({
            apisList: state.apisList.map((a) =>
              a.id === apiId
                ? {
                    ...a,
                    sampleResponse: trimSampleJson(formattedJson),
                    isTested: response.ok,
                    isAnalyzed: response.ok,
                  }
                : a,
            ),
            apiTestStates: {
              ...state.apiTestStates,
              [apiId]: {
                status: response.ok ? "success" : "error",
                sampleResponse: trimSampleJson(formattedJson),
                logs:
                  (state.apiTestStates[apiId]?.logs || "") +
                  `[${new Date().toLocaleTimeString()}] Response Status: ${response.status} ${response.statusText}\n` +
                  `[${new Date().toLocaleTimeString()}] Latency: ${duration}ms\n` +
                  recommendationLogs +
                  `[${new Date().toLocaleTimeString()}] Response Body:\n${formattedJson}`,
              },
            },
          }));

          get().triggerAutoSave();

          if (response.ok) {
            const { companyId, apisList } = get();
            const apiIndex = apisList.findIndex((a) => a.id === apiId);
            if (companyId && apiIndex !== -1) {
              analyzeSingleCompanyApi(companyId, apiIndex, formattedJson)
                .then((res) => {
                  if (res && res.success && res.data?.apiSchema) {
                    const generatedSchema = res.data.apiSchema;
                    set((state) => ({
                      apisList: state.apisList.map((a) =>
                        a.id === apiId
                          ? {
                              ...a,
                              apiSchema: generatedSchema,
                              isTested: true,
                              isAnalyzed: true,
                            }
                          : a,
                      ),
                    }));
                  }
                })
                .catch(() => {
                  // Silently ignore background schema generation failure during live test
                });
            }
          }
        } catch (err: any) {
          let suggestion = "";
          if (
            err.name === "TypeError" &&
            err.message?.toLowerCase().includes("failed to fetch")
          ) {
            suggestion =
              `\n⚠️ SUGGESTION: Connection failed or was blocked by CORS.\n` +
              `1. Make sure your local/remote server is running and the URL is correct.\n` +
              `2. Ensure your server permits Cross-Origin Requests (CORS) from 'softtechai.com' or localhost.\n` +
              `3. Verify if your API requires specific query parameters, headers, or a Bearer token.`;
          } else {
            suggestion = `\n⚠️ SUGGESTION: This might be due to CORS restrictions or wrong network configurations. If the API doesn't support CORS from local browser origins, the test request will fail locally, but the configuration is still valid for the server-side MCP bridge.`;
          }

          set((state) => ({
            apiTestStates: {
              ...state.apiTestStates,
              [apiId]: {
                status: "error",
                failCount: (state.apiTestStates[apiId]?.failCount || 0) + 1,
                logs:
                  (state.apiTestStates[apiId]?.logs || "") +
                  `[${new Date().toLocaleTimeString()}] Error: ${err.message || err}\n` +
                  `[${new Date().toLocaleTimeString()}] ${suggestion}\n` +
                  ((state.apiTestStates[apiId]?.failCount || 0) + 1 >= 3
                    ? `[${new Date().toLocaleTimeString()}] ⚠️ 3 live test attempts failed. Test API button disabled. Please enter your expected sample JSON in the Body / Response tab below and click "Analyze Sample JSON".\n`
                    : ""),
              },
            },
          }));
        }
      },

      handleSaveSampleResponse: async (apiId, sampleJson) => {
        let formattedJson = "";
        try {
          const parsed =
            typeof sampleJson === "string"
              ? JSON.parse(sampleJson.trim())
              : typeof sampleJson === "object" && sampleJson !== null
                ? sampleJson
                : JSON.parse(String(sampleJson || ""));
          formattedJson = JSON.stringify(parsed, null, 2);
        } catch (e) {
          formattedJson =
            typeof sampleJson === "string"
              ? sampleJson
              : String(sampleJson || "");
        }

        const trimmedJson = trimSampleJson(formattedJson);
        if (
          get().apisList.some(
            (api) => api.id === apiId && api.bodyMode === "multipart",
          )
        ) {
          set((state) => ({
            apisList: state.apisList.map((api) =>
              api.id === apiId ? { ...api, sampleResponse: trimmedJson } : api,
            ),
          }));
          get().triggerAutoSave();
          showToast(
            "Response sample saved to the draft. No upload was tested.",
            "success",
          );
          return;
        }

        set((state) => ({
          apisList: state.apisList.map((a) =>
            a.id === apiId
              ? {
                  ...a,
                  sampleResponse: trimmedJson,
                  isTested: true,
                  isAnalyzed: true,
                }
              : a,
          ),
          apiTestStates: {
            ...state.apiTestStates,
            [apiId]: {
              status: "success",
              sampleResponse: formattedJson,
              logs: `[${new Date().toLocaleTimeString()}] Custom sample response uploaded.\n[${new Date().toLocaleTimeString()}] Requesting AI schema analysis for this API...\n`,
            },
          },
        }));

        get().triggerAutoSave();

        const { companyId, apisList } = get();
        const apiIndex = apisList.findIndex((a) => a.id === apiId);

        if (companyId && apiIndex !== -1) {
          try {
            const res = await analyzeSingleCompanyApi(
              companyId,
              apiIndex,
              formattedJson,
            );
            if (res && res.success && res.data?.apiSchema) {
              const generatedSchema = res.data.apiSchema;
              set((state) => ({
                apisList: state.apisList.map((a) =>
                  a.id === apiId
                    ? {
                        ...a,
                        apiSchema: generatedSchema,
                        isTested: true,
                        isAnalyzed: true,
                      }
                    : a,
                ),
                apiTestStates: {
                  ...state.apiTestStates,
                  [apiId]: {
                    status: "success",
                    sampleResponse: formattedJson,
                    logs:
                      (state.apiTestStates[apiId]?.logs || "") +
                      `[${new Date().toLocaleTimeString()}] ✅ AI Schema generated successfully!\n` +
                      `Entity: "${generatedSchema.entity || "unknown"}", Fields: ${generatedSchema.fields?.length || 0}\n` +
                      `Sample Output:\n${formattedJson}`,
                  },
                },
              }));
              showToast(
                `API #${apiIndex + 1} schema generated via AI!`,
                "success",
              );
            } else {
              const errReason = res?.message || "Failed to generate AI schema.";
              showToast(`AI Analysis Warning: ${errReason}`, "warning");
            }
          } catch (err: any) {
            const errReason = err.message || "AI analysis request failed.";
            showToast(`AI Analysis Error: ${errReason}`, "error");
            set((state) => ({
              apiTestStates: {
                ...state.apiTestStates,
                [apiId]: {
                  status: "error",
                  logs:
                    (state.apiTestStates[apiId]?.logs || "") +
                    `[${new Date().toLocaleTimeString()}] ❌ AI Analysis Error: ${errReason}\n`,
                },
              },
            }));
          }
        } else {
          showToast(
            "Sample response uploaded and marked as analyzed!",
            "success",
          );
        }
      },

      triggerAutoSave: () => {
        clearTimeout(autoSaveTimer);
        const { companyId, apisList } = get();
        if (
          !companyId ||
          !apisList.length ||
          !apisList.every((api) => {
            try {
              return Boolean(
                api.apiName.trim() &&
                signupMultipartUrl(api.apiEndpoint).hostname,
              );
            } catch {
              return false;
            }
          })
        )
          return;
        autoSaveTimer = setTimeout(() => {
          if (
            get().companyId !== companyId ||
            get().apisList !== apisList ||
            get().isStepTwoPending
          )
            return;
          void get()
            .saveApiConfiguration()
            .catch(() => {});
        }, 3000);
      },

      saveOnboardingProgress: async () => {
        const {
          companyId,
          apisList,
          selectedLayout,
          selectedThemeColor,
          selectedAudienceDefault,
          signupOnboardingStep,
        } = get();
        if (!companyId) return false;
        try {
          if (apisList.length)
            await get().saveApiConfiguration({ forProvisioning: true });
          if (get().companyId !== companyId) return false;
          if (signupOnboardingStep >= 2) {
            const result = await saveCompanyUiSelection(companyId, {
              layout: selectedLayout || "auto",
              themeColor: selectedThemeColor || "#6366f1",
              audienceDefault: selectedAudienceDefault || "customer",
            });
            if (!result?.success) return false;
          }
          return true;
        } catch {
          return false;
        }
      },

      handleStepTwoSubmit: async (navigate) => {
        const { companyId, isStepTwoPending } = get();
        if (isStepTwoPending) return;
        if (!companyId) {
          showToast("Company ID is missing. Please restart signup.", "error");
          navigate({ to: "/signup/company" });
          return;
        }
        set({ isStepTwoPending: true });
        try {
          await get().saveApiConfiguration();
          set({ signupOnboardingStep: 2 });
          showToast("API configurations saved.", "success");
          navigate({ to: "/signup/onboarding-step2" });
        } catch {
          if (get().companyId === companyId)
            showToast(
              get().apiSaveFailure?.message ||
                "The API draft changed. Save again before continuing.",
              "error",
            );
        } finally {
          if (get().companyId === companyId) set({ isStepTwoPending: false });
        }
      },
      handleEndpointUrlChange: (apiId: string, inputUrl: string) => {
        const { apisList, updateApiField } = get();
        const api = apisList.find((a) => a.id === apiId);
        if (!api) return;
        if (api.bodyMode === "multipart") {
          updateApiField(
            apiId,
            "apiEndpoint",
            "https://" + inputUrl.replace(/^https?:\/\//, ""),
          );
          return;
        }

        if (inputUrl.includes("?")) {
          const [baseUrl, queryString] = inputUrl.split("?");
          const params = new URLSearchParams(queryString);
          const existingRows = parseJsonToRows(api.apiQueryParams, true).filter(
            (r) => r.key.trim() !== "",
          );
          let addedCount = 0;

          params.forEach((val, key) => {
            const existingIndex = existingRows.findIndex((r) => r.key === key);
            if (existingIndex >= 0) {
              existingRows[existingIndex].value = val;
            } else {
              existingRows.push({
                id: `row-${Date.now()}-${addedCount}`,
                key: key,
                value: val,
                isDynamic: true,
              });
            }
            addedCount++;
          });

          const cleanedBaseUrl = baseUrl.replace(/^https?:\/\//, "");
          updateApiField(apiId, "apiEndpoint", "https://" + cleanedBaseUrl);
          updateApiField(apiId, "apiQueryParams", rowsToJsonStr(existingRows));

          if (addedCount > 0) {
            showToast(
              `Auto-extracted ${addedCount} query parameter(s) from URL into Params tab!`,
              "success",
            );
          }
        } else {
          updateApiField(
            apiId,
            "apiEndpoint",
            "https://" + inputUrl.replace(/^https?:\/\//, ""),
          );
        }
      },
      importApisBatch: (
        importedApis: ApiConnection[],
        mode: "append" | "replace",
      ) => {
        if (!importedApis || importedApis.length === 0) return;

        const processedImported = importedApis.map((api) => {
          if (api.isWidgetEnabled === undefined) {
            const defaults = detectDefaultWidgetAndMapToggles(api);
            return {
              ...api,
              isWidgetEnabled: defaults.isWidgetEnabled,
              isMapViewEnabled: defaults.isMapViewEnabled,
            };
          }
          return api;
        });

        set((state) => {
          let updatedList: ApiConnection[];
          if (mode === "replace") {
            updatedList = [...processedImported];
          } else {
            const isSingleEmpty =
              state.apisList.length === 1 &&
              (!state.apisList[0].apiName ||
                !state.apisList[0].apiName.trim()) &&
              (!state.apisList[0].apiEndpoint ||
                state.apisList[0].apiEndpoint === "https://" ||
                state.apisList[0].apiEndpoint.trim() === "");

            if (isSingleEmpty) {
              updatedList = [...processedImported];
            } else {
              updatedList = [...state.apisList, ...processedImported];
            }
          }

          const updatedTestStates = { ...state.apiTestStates };
          processedImported.forEach((api) => {
            if (api.bodyMode === "multipart") {
              delete updatedTestStates[api.id];
              return;
            }
            const sample = api.sampleResponse || (api as any).sampleresponse;
            if (sample) {
              updatedTestStates[api.id] = {
                status: "success",
                logs: `[${new Date().toLocaleTimeString()}] Imported with sample payload (${api.apiMethod} ${api.apiEndpoint})\nReady for AI schema analysis.\n`,
                sampleResponse: sample,
              };
            }
          });

          return {
            apisList: updatedList,
            apiTestStates: updatedTestStates,
            apiSaveFailure: null,
          };
        });

        get().triggerAutoSave();
        showToast(
          `Successfully imported ${importedApis.length} API endpoint(s)!`,
          "success",
        );
      },
      applyTemplateSuggestions: (apiId, field, apiName, method) => {
        const { updateApiField } = get();
        const template = getSuggestionTemplate(apiName, method);
        const rows: ParamRow[] = Object.entries(template).map(
          ([k, v], idx) => ({
            id: `row-${Date.now()}-${idx}`,
            key: k,
            value: String(v ?? ""),
            isDynamic: true,
          }),
        );
        updateApiField(apiId, field, rowsToJsonStr(rows));
        showToast("Applied generic template suggestions!", "success");
      },
    }),
    {
      name: "softtech-signup-store",
      partialize: (state) => ({
        companyId: state.companyId,
        stepOneData: state.stepOneData,
        lastSavedStepOneData: state.lastSavedStepOneData,
        apisList: state.apisList,
        apiTestStates: Object.fromEntries(
          Object.entries(state.apiTestStates || {}).filter(
            ([_, v]) => v?.status === "success",
          ),
        ),
        selectedLayout: state.selectedLayout,
        selectedThemeColor: state.selectedThemeColor,
        isSignupOnboardingDone: state.isSignupOnboardingDone,
        signupOnboardingStep: state.signupOnboardingStep,
      }),
    },
  ),
);
