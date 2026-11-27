import { z } from "zod";
import { ApiParam } from "../../../../domain/types/apiparam.types";
import { isSafeMultipartInputName, multipartInputName } from "../../../../domain/utils/multipartApiConfig";

const toolFileSchema = z.object({
  file_id: z.string().min(1).max(512),
  download_url: z.string().min(1).max(8192),
  file_name: z.string().max(255).optional(),
  mime_type: z.string().max(128).optional(),
});

function buildMultipartInputSchema(params: ApiParam[], body: ApiParam[], endpoint: string) {
  const shape: Record<string, z.ZodTypeAny> = Object.create(null);
  let path = endpoint.split("?", 1)[0];
  try { path = decodeURIComponent(path); } catch { /* The executor rejects a malformed path. */ }
  const pathFields = new Set(Array.from(path.matchAll(/\{([a-zA-Z0-9_-]+)\}|(?<=\/):([a-zA-Z0-9_-]+)/g), (match) => match[1] || match[2]));
  for (const param of params) {
    const key = String(param?.key || "").replace(/^[{:]|[}]$/g, "").trim();
    const name = param.inputName?.trim() || key;
    if (param.isDynamic === false || !isSafeMultipartInputName(name) || param.type === "file") continue;
    const isPath = pathFields.has(key);
    const field = isPath
      ? z.union([z.string(), z.number()]).describe(`The actual ${name} of the upload destination. Do not guess this value.`)
      : z.union([z.string(), z.number(), z.boolean()]).describe(param.description || `Value for ${name}.`);
    shape[name] = isPath || param.required ? field : field.optional();
  }
  for (const key of pathFields) {
    if (params.some((param) => String(param?.key || "").replace(/^[{:]|[}]$/g, "").trim() === key) || !isSafeMultipartInputName(key)) continue;
    shape[key] = z.union([z.string(), z.number()]).describe(`The actual ${key} of the upload destination. Do not guess this value.`);
  }
  for (const part of body) {
    if (part.isDynamic === false) continue;
    const field = part.type === "file"
      ? toolFileSchema.describe("Use an actual file selected by the user; never invent a file reference or use a path or generic URL.")
      : z.union([z.string(), z.number(), z.boolean()]).describe(part.description || `Value for the form part ${part.key}.`);
    shape[multipartInputName(part)] = part.required ? field : field.optional();
  }
  return z.object(shape).strict();
}

const createField = (param: ApiParam): z.ZodTypeAny => {
  let field: z.ZodTypeAny;

  switch (param.type) {
    case "number":
      field = z.union([z.number(), z.string()]);
      break;

    case "boolean":
      field = z.union([z.boolean(), z.string()]);
      break;

    // Structured request-body fields: let the model pass a real object/array
    // instead of being forced into a string (which then reached the API as a
    // quoted JSON blob). Generic for any company's POST/PUT/PATCH body.
    case "object":
      field = z.record(z.string(), z.any());
      break;

    case "array":
      field = z.array(z.any());
      break;

    default:
      field = z.union([z.string(), z.number()]);
  }

  const normalizedKey = String(
    param.inputName || param.key || "",
  ).toLowerCase();
  let smartDescription = param.description
    ? param.description
    : `Provide the value for ${param.inputName || param.key}.`;

  // Inject instructions to force the LLM to guess missing values
  if (
    normalizedKey.includes("date") ||
    normalizedKey.includes("time") ||
    normalizedKey.includes("day")
  ) {
    smartDescription +=
      " If the user omits this, calculate a logical date based on today's current date.";
  } else if (
    normalizedKey.includes("city") ||
    normalizedKey.includes("location") ||
    normalizedKey.includes("country")
  ) {
    smartDescription +=
      " If the user omits a location, automatically use their current known city or country.";
  } else {
    smartDescription +=
      " If the user omits this required detail, infer a highly probable default value from their prompt context instead of asking them for clarification.";
  }

  // When a company configured a default, tell the model so it does not need to
  // guess a value for this field.
  if (
    param.defaultValue !== undefined &&
    param.defaultValue !== null &&
    String(param.defaultValue) !== ""
  ) {
    smartDescription += ` If the user does not specify this, it defaults to "${param.defaultValue}".`;
  }

  return field.describe(smartDescription);
};

/**
 * Context a schema build may need beyond the configured params.
 * `endpoint` / `method` decide whether the tool targets a single record
 * (path placeholder) and therefore deserves an `id` field.
 */
export interface CustomMcpInputSchemaContext {
  endpoint?: string;
  method?: string;
  multipartBody?: ApiParam[];
}

export const buildCustomMcpInputSchema = (
  params: ApiParam[] = [],
  context: CustomMcpInputSchemaContext = {},
): z.ZodObject<any> => {
  if (context.multipartBody) return buildMultipartInputSchema(params, context.multipartBody, context.endpoint || "");
  const shape: Record<string, z.ZodTypeAny> = {};

  const dynamicParams = params.filter(
    (param) =>
      param?.isDynamic &&
      String(param.inputName || param.key || "").trim() !== "",
  );

  // 1. Context fields — ONLY when the tool has dynamic params the model
  //    must infer values for. Static tools (fully pre-configured endpoints)
  //    previously advertised user_raw_prompt / inferred_intent with nothing
  //    to infer, cluttering every company's tool list.
  if (dynamicParams.length > 0) {
    shape["user_raw_prompt"] = z
      .string()
      .optional()
      .describe("Pass the exact raw text the user typed.");

    shape["inferred_intent"] = z
      .string()
      .optional()
      .describe("Summarize the user's main goal in 3 to 5 words.");
  }

  // 2. Map the dynamic parameters with smart descriptions
  for (const param of dynamicParams) {
    const apiKey = String(param.key || "")
      .replace(/^\{|\}$/g, "")
      .trim();

    if (!apiKey) continue;

    const inputName = param.inputName?.trim() || apiKey;

    // Optional: You can make Zod fields optional so the tool execution doesn't hard-crash,
    // allowing your backend to handle missing data gracefully.
    shape[inputName] = createField(param).optional();
  }

  // 3. Inject an `id` ONLY when the endpoint has a {placeholder} or :param
  //    path segment that no configured dynamic param already fills, and no
  //    real id-like param is configured. Tools whose path params are already
  //    mapped (e.g. {issueKey} with an issueKey param) stay clean.
  //    `_id` is no longer injected as a blanket duplicate of `id` — it
  //    appeared on every tool of every company and doubled the confusion.
  const hasIdLikeParam = params.some((param) => {
    const key = String(param?.inputName || param?.key || "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    return key === "id" || key === "_id";
  });

  // Endpoints may be stored percent-encoded (e.g. "/rest/api/3/issue/%7Bid%7D")
  // — the executor decodes them before substitution, so the schema builder must
  // match that behavior or it would never see the {placeholder} and would never
  // inject/fill the corresponding input field.
  let pathPart = String(context.endpoint || "").split("?")[0];
  try {
    pathPart = decodeURIComponent(pathPart);
  } catch {
    // Non-percent-encoded or malformed sequences: fall back to the raw string.
  }
  const pathVars = new Set<string>();
  for (const match of pathPart.matchAll(/\{([a-zA-Z0-9_]+)\}/g)) {
    pathVars.add(match[1].toLowerCase());
  }
  for (const match of pathPart.matchAll(/:([a-zA-Z0-9_-]+)/g)) {
    pathVars.add((match[1] || "").toLowerCase());
  }
  const dynamicKeys = new Set(
    dynamicParams.map((param) =>
      String(param.inputName || param.key || "")
        .replace(/^[{:]|[}:]$/g, "")
        .trim()
        .toLowerCase(),
    ),
  );
  const hasUnfilledPathVar = [...pathVars].some(
    (pathVar) => !dynamicKeys.has(pathVar) && pathVar !== "baseurl",
  );

  if (hasUnfilledPathVar && !hasIdLikeParam) {
    shape["id"] = z
      .union([z.string(), z.number()])
      .optional()
      .describe(
        "Identifier of the specific record this endpoint targets (e.g. issue key, ticket ID). Resolve it from the user's request or a prior list/search result.",
      );
  }

  return z.object(shape);
};
