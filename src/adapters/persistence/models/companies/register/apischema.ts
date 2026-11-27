import mongoose from "mongoose";

export const ApiSchema = new mongoose.Schema(
  {
    id: { type: String },
    name: { type: String, required: true },

    mcpToolName: { type: String },
    mcpDescription: { type: String },

    baseUrl: { type: String, required: true },
    endpoint: { type: String, required: true },
    method: { type: String, default: "GET" },

    authType: { type: String },
    requiresAuth: { type: Boolean, default: false },

    headers: { type: [mongoose.Schema.Types.Mixed], default: [] },

    params: { type: [mongoose.Schema.Types.Mixed], default: [] },

    bodyMode: { type: String, enum: ["json", "multipart"], default: "json" },
    body: { type: [mongoose.Schema.Types.Mixed], default: [] },

    apiKey: { type: String },
    authHeader: { type: String },
    bearerToken: { type: String },

    oauth: {
      authorizationUrl: { type: String },
      tokenUrl: { type: String },
      clientId: { type: String },
      clientSecret: { type: String },
      scopes: { type: [String], default: undefined },
      flow: { type: String },
    },

    platformType: { type: String, default: "web" },
    audience: { type: String, default: "" },

    isCheckout: { type: Boolean, default: false },
    webCheckoutUrl: { type: String },
    mobileDeepLinkUrl: { type: String },
    // Legacy field name kept so previously-saved APIs still resolve.
    mobileDeepLink: { type: String },

    // Real-Time Live Data Stream (WebSocket / SSE)
    isRealtimeApi: { type: Boolean, default: false },
    streamUrl: { type: String },

    apiSchema: { type: mongoose.Schema.Types.Mixed },

    inputFieldMap: { type: [mongoose.Schema.Types.Mixed], default: [] },

    outputFieldMap: { type: [mongoose.Schema.Types.Mixed], default: [] },

    fallbackWidget: { type: String },

    mcpResourceUri: { type: String },

    isWidgetEnabled: { type: Boolean, default: true },
    isMapViewEnabled: { type: Boolean, default: false },
    uiConfig: { type: mongoose.Schema.Types.Mixed },
    sampleResponse: { type: mongoose.Schema.Types.Mixed },

    testedonregister: { type: Boolean, default: false },
  },
  { _id: false, strict: false },
);
