import YAML from "yaml";
import { ApiConnection } from "../../interfaces/auth/signup.interface";
import { WidgetAudience } from "../../domain/entities/GenericWidget";
import type { ApiFieldRow } from "../mcp/apiFieldRows";
import { schemaToMock } from "./schemaToMock";
import {
  addMultipartPathFields,
  assertMultipartMethod,
  isMultipartFramingHeader,
  isStructuredPartMediaType,
  multipartScalarType,
  normalizeMultipartRows,
} from "./multipartImportFields";

export interface ExtendedApiConnection extends ApiConnection {
  isInternalAuthRoute?: boolean;
}

export interface ParsedOpenApiResult {
  success: boolean;
  apis: ExtendedApiConnection[];
  title?: string;
  description?: string;
  version?: string;
  baseUrl?: string;
  globalAuthType?: string;
  globalAuthHeader?: string;
  globalCredentials?: string;
  globalOAuthDetails?: {
    authorizationUrl?: string;
    tokenUrl?: string;
    clientId?: string;
  };
  warnings: string[];
  error?: string;
}

/**
 * Checks if a route path is an internal auth / identity / session endpoint.
 */
export function isInternalAuthPath(path: string): boolean {
  const p = (path || "").toLowerCase();
  return (
    // General auth routes
    p.includes("/auth/") ||
    p.endsWith("/auth") ||
    p.includes("/oauth/") ||
    p.endsWith("/oauth") ||
    p.includes("/oauth2/") ||
    // Specific session/auth actions
    p.includes("/login") ||
    p.includes("/signin") ||
    p.includes("/sign-in") ||
    p.includes("/register") ||
    p.includes("/signup") ||
    p.includes("/sign-up") ||
    p.includes("/logout") ||
    p.includes("/signout") ||
    p.includes("/sign-out") ||
    p.includes("/mfa") ||
    p.includes("/2fa") ||
    p.includes("/challenge") ||
    p.includes("/verify-email") ||
    p.includes("/resend-verification") ||
    p.includes("/verify-otp") ||
    p.includes("/send-otp") ||
    p.includes("/refresh-token") ||
    p.includes("/refreshtoken") ||
    // Password reset & recovery
    p.includes("password") ||
    p.includes("forgot") ||
    p.includes("reset-pass") ||
    // OAuth endpoints & callbacks
    p.includes("/callback") ||
    p.includes("/authorize") ||
    p.includes("/token") ||
    // Internal user/profile auth endpoints
    p.includes("/auth/me") ||
    p.endsWith("/me") ||
    p.includes("/current-user") ||
    p.includes("/profile/update") ||
    p.includes("/user/password") ||
    p.includes("/users/password")
  );
}

/**
 * Automatically infers if an API endpoint requires user authentication (Protected Resource).
 */
export function inferRequiresAuth(
  endpoint: string,
  method: string,
  authType?: string,
  hasExplicitAuth?: boolean,
): boolean {
  if (authType === "No Auth" || authType === "none") return false;
  const m = (method || "GET").toUpperCase();
  if (m !== "GET") return true;

  const p = (endpoint || "").toLowerCase();
  return (
    hasExplicitAuth === true ||
    p.includes("/me") ||
    p.includes("/user") ||
    p.includes("/profile") ||
    p.includes("/account") ||
    p.includes("/booking") ||
    p.includes("/order") ||
    p.includes("/cart") ||
    p.includes("/checkout") ||
    p.includes("/history") ||
    p.includes("/favorite") ||
    p.includes("/saved") ||
    p.includes("/notification") ||
    p.includes("/payment") ||
    p.includes("/dashboard") ||
    p.includes("/reservation") ||
    p.includes("/my-")
  );
}

/**
 * Resolves local JSON schema references ($ref) in the document.
 */
function resolveRef(ref: string, rootDoc: any): any {
  if (!ref || typeof ref !== "string" || !ref.startsWith("#/")) return null;
  const parts = ref.replace(/^#\//, "").split("/");
  let current = rootDoc;
  for (const part of parts) {
    if (current && typeof current === "object" && part in current) {
      current = current[part];
    } else {
      return null;
    }
  }
  return current;
}

/**
 * Recursively dereferences an object against the root OpenAPI document.
 */
function dereferenceSchema(schema: any, rootDoc: any, visited = new Set<string>()): any {
  if (!schema || typeof schema !== "object") return schema;

  if (schema.$ref && typeof schema.$ref === "string") {
    if (visited.has(schema.$ref)) {
      return { type: "object", description: "Circular reference" };
    }
    const resolved = resolveRef(schema.$ref, rootDoc);
    if (resolved) {
      return dereferenceSchema(resolved, rootDoc, new Set(visited).add(schema.$ref));
    }
    return schema;
  }

  if (Array.isArray(schema)) {
    return schema.map((item) => dereferenceSchema(item, rootDoc, visited));
  }

  return Object.fromEntries(Object.entries(schema).map(([key, value]) => [key, dereferenceSchema(value, rootDoc, visited)]));
}

function isMultipartMediaType(mediaType: unknown): boolean {
  return typeof mediaType === "string" && mediaType.split(";", 1)[0].trim().toLowerCase() === "multipart/form-data";
}

function composed(schema: any): boolean {
  return Boolean(schema?.$ref || schema?.allOf || schema?.oneOf || schema?.anyOf);
}

function multipartSchemaRow(key: string, schema: any, required: boolean, encoding?: any) {
  if (schema?.type === "array" || schema?.items || schema?.multiple === true) {
    throw new Error(`Multipart array or multiple values for "${key}" are not supported. Declare separately named single parts.`);
  }
  if (!schema || composed(schema) || schema.type === "object" || schema.properties || Array.isArray(schema.type)) {
    throw new Error(`Unsupported structured multipart part "${key}". Declare a scalar or a single binary file.`);
  }
  if (encoding?.headers && Object.keys(encoding.headers).length) {
    throw new Error(`Custom part headers on "${key}" are not supported. Use a plain scalar or single file part.`);
  }
  if (schema.format === "byte" || schema.format === "base64" || (schema.contentEncoding && schema.contentEncoding !== "binary")) {
    throw new Error(`Encoded multipart part "${key}" is not supported. Declare a single binary file instead.`);
  }
  const mediaType = encoding?.contentType || schema.contentMediaType;
  if (typeof mediaType === "string" && /\bmultipart\//i.test(mediaType)) {
    throw new Error(`Nested multipart part "${key}" is not supported. Declare separately named scalar or single-file parts.`);
  }
  const binary = schema.format === "binary" || schema.contentEncoding === "binary" ||
    (typeof mediaType === "string" && /^application\/octet-stream\s*(?:;|$)/i.test(mediaType));
  if (schema.type === "file" || (binary && (!schema.type || schema.type === "string"))) {
    return { key, required, type: "file", maxFileBytes: schema.maxFileBytes ?? schema["x-max-file-bytes"] ?? schema.maxLength };
  }
  const type = multipartScalarType(schema.type);
  if (binary || !type || isStructuredPartMediaType(encoding?.contentType) || isStructuredPartMediaType(schema.contentMediaType)) {
    throw new Error(`Unsupported multipart part "${key}". Use a scalar text field or a single binary file, not a structured part.`);
  }
  return { key, type, required, isDynamic: true, value: schema.default ?? schema.example };
}

function openApiMultipartRows(media: any) {
  const schema = media?.schema;
  if (!schema || composed(schema) || (schema.type && schema.type !== "object") || !schema.properties ||
      typeof schema.properties !== "object" || Array.isArray(schema.properties) || schema.additionalProperties || schema.patternProperties) {
    throw new Error("Declare the multipart schema as an object with explicitly named scalar or single-file properties; arrays and free-form objects are not supported.");
  }
  const required = new Set(Array.isArray(schema.required) ? schema.required : []);
  return Object.entries(schema.properties).map(([key, prop]) => multipartSchemaRow(key, prop, required.has(key), media.encoding?.[key]));
}

/**
 * Parses an OpenAPI 3.0 / 3.1 or Swagger 2.0 document into a list of SoftTech ApiConnection objects.
 */
export function parseOpenApiDocument(
  rawInput: string | object,
  defaultAudience: WidgetAudience = "customer"
): ParsedOpenApiResult {
  const warnings: string[] = [];
  let doc: any = null;

  try {
    if (typeof rawInput === "string") {
      const trimmed = rawInput.trim();
      if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
        doc = JSON.parse(trimmed);
      } else {
        doc = YAML.parse(trimmed);
      }
    } else {
      doc = rawInput;
    }
  } catch (err: any) {
    return {
      success: false,
      apis: [],
      warnings: [],
      error: `Failed to parse document: ${err.message || "Invalid JSON/YAML syntax"}`,
    };
  }

  if (!doc || typeof doc !== "object") {
    return {
      success: false,
      apis: [],
      warnings: [],
      error: "Provided document is empty or not a valid OpenAPI / Swagger object.",
    };
  }

  const isOpenApi3 = Boolean(doc.openapi && String(doc.openapi).startsWith("3"));
  const isSwagger2 = Boolean(doc.swagger && String(doc.swagger).startsWith("2"));

  if (!isOpenApi3 && !isSwagger2 && !doc.paths) {
    return {
      success: false,
      apis: [],
      warnings: [],
      error: "Unrecognized API specification. Document must contain 'openapi', 'swagger', or 'paths'.",
    };
  }

  const title = doc.info?.title || "Imported API Collection";
  const description = doc.info?.description || "";
  const version = doc.info?.version || "1.0.0";

  // 1. Determine Base URL
  let baseUrl = "";
  if (isOpenApi3 && Array.isArray(doc.servers) && doc.servers.length > 0) {
    let serverUrl = doc.servers[0].url || "";
    if (doc.servers[0].variables) {
      for (const [vName, vObj] of Object.entries<any>(doc.servers[0].variables)) {
        const defaultVal = vObj?.default || "";
        serverUrl = serverUrl.replace(new RegExp(`\\{${vName}\\}`, "g"), defaultVal);
      }
    }
    baseUrl = serverUrl;
  } else if (isSwagger2) {
    const scheme = (doc.schemes && doc.schemes[0]) || "https";
    const host = doc.host || "";
    const basePath = doc.basePath || "";
    if (host) {
      baseUrl = `${scheme}://${host}${basePath}`;
    } else if (basePath) {
      baseUrl = basePath;
    }
  }

  if (baseUrl.endsWith("/")) {
    baseUrl = baseUrl.slice(0, -1);
  }

  // 2. Extract Security Schemes
  const securitySchemes: Record<string, any> = {};
  if (isOpenApi3 && doc.components?.securitySchemes) {
    Object.assign(securitySchemes, doc.components.securitySchemes);
  } else if (isSwagger2 && doc.securityDefinitions) {
    Object.assign(securitySchemes, doc.securityDefinitions);
  }

  const globalSecurity = Array.isArray(doc.security) ? doc.security : [];

  let globalAuthType = "No Auth";
  let globalAuthHeader = "";
  let globalOAuthDetails: { authorizationUrl?: string; tokenUrl?: string; clientId?: string } | undefined = undefined;

  // Extract global default auth from first security scheme if available
  for (const [sKey, scheme] of Object.entries<any>(securitySchemes)) {
    const schemeType = (scheme.type || "").toLowerCase();
    if (schemeType === "http" && scheme.scheme?.toLowerCase() === "bearer") {
      globalAuthType = "Bearer Token";
      globalAuthHeader = "Authorization";
      break;
    } else if (schemeType === "apikey") {
      globalAuthType = "API Key";
      globalAuthHeader = scheme.name || "X-API-KEY";
      break;
    } else if (schemeType === "oauth2") {
      globalAuthType = "OAuth 2.0";
      const flow = scheme.flows?.authorizationCode || scheme.flows?.implicit || scheme.flows?.clientCredentials || scheme.flows?.password;
      globalOAuthDetails = {
        authorizationUrl: flow?.authorizationUrl || scheme.authorizationUrl || "",
        tokenUrl: flow?.tokenUrl || scheme.tokenUrl || "",
      };
      break;
    }
  }

  const apis: ExtendedApiConnection[] = [];
  const paths = doc.paths || {};
  const httpMethods = ["get", "post", "put", "patch", "delete", "head", "options", "trace"] as const;

  for (const [pathKey, pathItem] of Object.entries<any>(paths)) {
    if (!pathItem || typeof pathItem !== "object") continue;

    const pathLevelParams = Array.isArray(pathItem.parameters) ? pathItem.parameters : [];

    for (const method of httpMethods) {
      const operation = pathItem[method];
      if (!operation || typeof operation !== "object") continue;

      const upperMethod = method.toUpperCase() as "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

      const rawParams = [
        ...pathLevelParams,
        ...(Array.isArray(operation.parameters) ? operation.parameters : []),
      ];

      const parameters = rawParams.map((p) => dereferenceSchema(p, doc));
      const reqBody = isOpenApi3 && operation.requestBody ? dereferenceSchema(operation.requestBody, doc) : undefined;
      const content = reqBody?.content;
      const multipartKey = Object.keys(content || {}).find(isMultipartMediaType);
      const formParams = parameters.filter((p) => p?.in === "formData");
      const consumes = operation.consumes ?? doc.consumes;
      const declaresMultipart = Array.isArray(consumes) && consumes.some(isMultipartMediaType);
      const swaggerFile = formParams.some((p) => p.type === "file" || p.items?.type === "file");
      const swaggerMultipart = isSwagger2 && (swaggerFile || (declaresMultipart && (formParams.length > 0 || operation.consumes)));
      // Keep explicit JSON as the default when the operation offers both representations.
      const multipart = Boolean((multipartKey && !content["application/json"]) || swaggerMultipart);

      if (["head", "options", "trace"].includes(method)) {
        if (multipart) warnings.push(`Skipped ${upperMethod} ${pathKey}: use POST, PUT or PATCH for a multipart body.`);
        continue;
      }
      const apiName =
        operation.summary ||
        operation.operationId ||
        operation.description ||
        `${upperMethod} ${pathKey}`;

      const formattedPath = pathKey.startsWith("/") ? pathKey : `/${pathKey}`;
      const fullEndpoint = baseUrl ? `${baseUrl}${formattedPath}` : formattedPath;

      // Determine Audience
      let audience: WidgetAudience = defaultAudience;
      const lowerTags = Array.isArray(operation.tags)
        ? operation.tags.map((t: string) => String(t).toLowerCase()).join(" ")
        : "";
      const lowerPath = pathKey.toLowerCase();
      if (
        lowerTags.includes("admin") ||
        lowerTags.includes("backoffice") ||
        lowerPath.includes("/admin") ||
        lowerPath.includes("/manage")
      ) {
        audience = "admin";
      }

      // Check if internal identity/auth route
      const isInternalAuthRoute = isInternalAuthPath(pathKey);

      // Query Parameters
      const queryParamsList = parameters.filter((p) => p && p.in === "query");
      let queryRows: ApiFieldRow[] = queryParamsList.map((p) => {
        let defaultVal = "";
        if (p.schema) {
          defaultVal = p.schema.default !== undefined ? String(p.schema.default) : (p.schema.example !== undefined ? String(p.schema.example) : "");
        } else if (p.default !== undefined) {
          defaultVal = String(p.default);
        }
        return { key: p.name || "", value: defaultVal, isDynamic: true };
      });

      // Headers
      const headerParamsList = parameters.filter((p) => p?.in === "header" && !(multipart && isMultipartFramingHeader(p.name || "")));
      let apiHeaders = "";
      if (headerParamsList.length > 0) {
        const rows = headerParamsList.map((p) => {
          let defaultVal = "";
          if (p.schema) {
            defaultVal = p.schema.default !== undefined ? String(p.schema.default) : (p.schema.example !== undefined ? String(p.schema.example) : "");
          }
          return {
            key: p.name || "",
            value: defaultVal,
            isDynamic: false,
          };
        });
        apiHeaders = JSON.stringify(rows, null, 2);
      }

      // Request Body
      let apiRequestBody = "";
      if (multipart) {
        try {
          assertMultipartMethod(upperMethod);
          if (isSwagger2 && consumes?.length && !declaresMultipart) throw new Error("Declare multipart/form-data in consumes for file uploads.");
          if (isSwagger2 && parameters.some((p) => p?.in === "body")) throw new Error("Use formData parameters instead of mixing body and formData in one operation.");
          const parts = swaggerMultipart
            ? formParams.map((p) => multipartSchemaRow(p.name, p, p.required === true))
            : openApiMultipartRows(content[multipartKey!]);
          queryRows = addMultipartPathFields(formattedPath, queryRows);
          const rows = normalizeMultipartRows(parts, (message) => warnings.push(`${upperMethod} ${pathKey}: ${message}`));
          apiRequestBody = JSON.stringify(rows, null, 2);
        } catch (error) {
          warnings.push(`Skipped ${upperMethod} ${pathKey}: ${error instanceof Error ? error.message : "Invalid multipart definition."}`);
          continue;
        }
      } else if (isOpenApi3 && reqBody) {
        const jsonContent = content?.["application/json"] || content?.["*/*"];
        if (jsonContent?.schema) {
          const mockBody = schemaToMock(jsonContent.schema);
          apiRequestBody = JSON.stringify(mockBody, null, 2);
        } else if (jsonContent?.example) {
          apiRequestBody = JSON.stringify(jsonContent.example, null, 2);
        }
      } else if (isSwagger2) {
        const bodyParam = parameters.find((p) => p && p.in === "body");
        if (bodyParam?.schema) {
          const mockBody = schemaToMock(bodyParam.schema);
          apiRequestBody = JSON.stringify(mockBody, null, 2);
        }
      }

      // Sample Response
      let sampleResponse = "";
      // An upload import describes inputs only; neither a response example nor a mock verifies it.
      if (!multipart && operation.responses) {
        const successRespKey =
          Object.keys(operation.responses).find((k) => k.startsWith("2") || k === "default") ||
          "200";
        const rawResp = operation.responses[successRespKey];
        if (rawResp) {
          const resp = dereferenceSchema(rawResp, doc);
          if (isOpenApi3 && resp.content?.["application/json"]) {
            const jsonResp = resp.content["application/json"];
            if (jsonResp.example !== undefined) {
              sampleResponse = JSON.stringify(jsonResp.example, null, 2);
            } else if (jsonResp.examples && Object.keys(jsonResp.examples).length > 0) {
              const firstExKey = Object.keys(jsonResp.examples)[0];
              const exVal = jsonResp.examples[firstExKey]?.value ?? jsonResp.examples[firstExKey];
              sampleResponse = JSON.stringify(exVal, null, 2);
            } else if (jsonResp.schema) {
              const mock = schemaToMock(jsonResp.schema);
              sampleResponse = JSON.stringify(mock, null, 2);
            }
          } else if (isSwagger2 && resp.schema) {
            const mock = schemaToMock(resp.schema);
            sampleResponse = JSON.stringify(mock, null, 2);
          } else if (resp.examples?.["application/json"]) {
            sampleResponse = JSON.stringify(resp.examples["application/json"], null, 2);
          }
        }
      }

      // Auto-fill mock response for mutation methods (POST, PUT, PATCH, DELETE)
      if (!multipart && !sampleResponse && upperMethod !== "GET") {
        sampleResponse = JSON.stringify(
          upperMethod === "POST"
            ? {
                id: `res_${10000 + apis.length + 1}`,
                success: true,
                status: "created",
                message: `${apiName} created successfully`,
              }
            : upperMethod === "DELETE"
              ? {
                  success: true,
                  status: "deleted",
                  message: `${apiName} deleted successfully`,
                }
              : {
                  success: true,
                  status: "updated",
                  message: `${apiName} updated successfully`,
                },
          null,
          2,
        );
      }

      // Auth Scheme
      let apiAuthType = globalAuthType;
      let apiAuthHeader = globalAuthHeader;
      let isUserOAuth = globalAuthType === "OAuth 2.0";
      let oauthAuthorizationUrl = globalOAuthDetails?.authorizationUrl || "";
      let oauthTokenUrl = globalOAuthDetails?.tokenUrl || "";

      const opSecurity = Array.isArray(operation.security)
        ? operation.security
        : globalSecurity;

      // An empty security requirement is an anonymous alternative (including security: []).
      if (multipart && (!opSecurity.length || opSecurity.some((entry: object) => entry && !Object.keys(entry).length))) {
        apiAuthType = "No Auth";
        apiAuthHeader = "";
        isUserOAuth = false;
        oauthAuthorizationUrl = "";
        oauthTokenUrl = "";
      } else if (opSecurity.length > 0) {
        const firstSecObj = opSecurity[0];
        const secSchemeKey = Object.keys(firstSecObj)[0];
        if (secSchemeKey && securitySchemes[secSchemeKey]) {
          const scheme = securitySchemes[secSchemeKey];
          const schemeType = (scheme.type || "").toLowerCase();

          if (schemeType === "http" && scheme.scheme?.toLowerCase() === "bearer") {
            apiAuthType = "Bearer Token";
            apiAuthHeader = "Authorization";
          } else if (schemeType === "apikey") {
            apiAuthType = "API Key";
            apiAuthHeader = scheme.name || "X-API-KEY";
          } else if (schemeType === "oauth2") {
            apiAuthType = "OAuth 2.0";
            isUserOAuth = true;
            if (isOpenApi3 && scheme.flows) {
              const flow =
                scheme.flows.authorizationCode ||
                scheme.flows.implicit ||
                scheme.flows.clientCredentials ||
                scheme.flows.password;
              if (flow) {
                oauthAuthorizationUrl = flow.authorizationUrl || "";
                oauthTokenUrl = flow.tokenUrl || "";
              }
            } else if (isSwagger2) {
              oauthAuthorizationUrl = scheme.authorizationUrl || "";
              oauthTokenUrl = scheme.tokenUrl || "";
            }
          } else if (schemeType === "basic" || (schemeType === "http" && scheme.scheme?.toLowerCase() === "basic")) {
            apiAuthType = "Basic Auth";
            apiAuthHeader = "Authorization";
          }
        }
      }

      // Realtime Live Stream Check
      let isRealtimeApi = false;
      let streamUrl = "";
      const lowerOpText = `${pathKey} ${operation.summary || ""} ${operation.description || ""}`.toLowerCase();
      if (
        lowerOpText.includes("websocket") ||
        lowerOpText.includes("ws://") ||
        lowerOpText.includes("wss://") ||
        lowerOpText.includes("realtime") ||
        lowerOpText.includes("socket.io") ||
        lowerOpText.includes("sse")
      ) {
        isRealtimeApi = true;
        streamUrl = fullEndpoint.replace(/^http/, "ws");
      }

      apis.push({
        id: `api-import-${Date.now()}-${apis.length + 1}`,
        apiName: apiName.slice(0, 80),
        apiMethod: upperMethod,
        apiEndpoint: fullEndpoint,
        apiAuthType,
        apiAuthHeader,
        isUserOAuth,
        oauthAuthorizationUrl,
        oauthTokenUrl,
        apiQueryParams: queryRows.length ? JSON.stringify(queryRows, null, 2) : "",
        apiHeaders,
        bodyMode: multipart ? "multipart" : "json",
        apiRequestBody,
        audience,
        isInternalAuthRoute,
        isRealtimeApi,
        streamUrl,
        requiresAuth: inferRequiresAuth(
          fullEndpoint,
          upperMethod,
          apiAuthType,
          opSecurity.length > 0,
        ),
        sampleResponse: sampleResponse || undefined,
        isTested: !multipart && (Boolean(sampleResponse) || upperMethod !== "GET"),
        isAnalyzed: !multipart && (Boolean(sampleResponse) || upperMethod !== "GET"),
      });
    }
  }

  if (apis.length === 0 && !warnings.length) {
    warnings.push("Document was parsed successfully but no HTTP operations were discovered under 'paths'.");
  }

  return {
    success: true,
    apis,
    title,
    description,
    version,
    baseUrl,
    globalAuthType,
    globalAuthHeader,
    globalOAuthDetails,
    warnings,
  };
}
