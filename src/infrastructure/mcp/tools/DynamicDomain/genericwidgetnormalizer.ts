import { ApiSchema } from "../../schema_analyzer/interfaces";
import { inferSemanticKind, semanticValue, extractOperationReceipt, isWorkItemRelationshipKey } from "./recordSemantics";
import { projectWeatherWidget } from "./weatherWidgetData";
import { GenericWidgetResult, WidgetAction, WidgetEditContract, WidgetDocumentEditContract, WidgetEditIdentifier } from "../../../../domain/types/genericWidget.types";
import { JsonValue } from "../../../../domain/types/mcpjsonprimitive.types";
import { CapabilitiesResult } from "../../../../domain/types/mcpcapabilities.types";
import {
  CollectionResult,
  FieldSchema,
} from "../../../../domain/types/mcpcollection.types";
import { PaginationResult } from "../../../../domain/types/mcppagination.types";
import { WidgetAudience } from "../../../../domain/types/widgetaudience.types";
import { PlatformType } from "../../../../domain/types/widgetplatform.types";

/**
 * Registered MCP tool ids that back each CRUD action for an entity. Resolved
 * once per company at tool-registration time and passed in so the widget's
 * action buttons target real tools instead of display names. Any role may be
 * absent when the company did not register a tool for it.
 */
export interface ActionToolLinks {
  listTool?: string;
  detail?: string;
  detailIdentifiers?: WidgetEditIdentifier[];
  create?: string;
  update?: string;
  updateEdit?: WidgetEditContract;
  updateDocumentEdit?: WidgetDocumentEditContract;
  updateEditRoute?: string;
  delete?: string;
  categoryTool?: string;
  categoryParam?: string;
  optionsTool?: string;
  /** Tool that checks an item's date availability / booked calendar. */
  availability?: string;
  /**
   * Set of tool IDs that are "helper" tools — they support main tools
   * (listing, detail, search) but should never render their own widget.
   * When a tool's ID is in this set, the handler returns text-only.
   * Examples: availability check, stock check, coupon validation.
   */
  helperTools?: Set<string>;
}

const airPollutionComponents = ["co", "no", "no2", "o3", "so2", "pm2_5", "pm10", "nh3"];
const maxAirQualityReadings = 24;

/** Projects the documented OpenWeather payload before generic list flattening. */
export function normalizeAirQualityResponseToWidget(
  companyName: string,
  apiName: string,
  response: unknown,
  apiSchema?: ApiSchema,
  audience?: WidgetAudience,
  platformType?: PlatformType,
  themeColor?: string,
): GenericWidgetResult {
  const object = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === "object" && !Array.isArray(value);
  const source = object(response) && response.success !== false && response.ok !== false && !response.error
    ? response : {};
  const normalizedPath = (path: string) => path.trim().replace(/\[(?:\d*)\]|\.\d+(?=\.|$)/g, "");
  const hidden = (Array.isArray(apiSchema?.fields) ? apiSchema.fields : [])
    .filter((field) => field?.hidden)
    .map((field) => normalizedPath(String(field.path || field.key || "")))
    .filter(Boolean);
  const dataPath = normalizedPath(String(apiSchema?.dataPath || ""));
  const isHidden = (path: string) => {
    const rowPath = path.startsWith("list.") ? path.slice("list.".length) : undefined;
    const candidates = [path, path.split(".").pop(), rowPath, rowPath && dataPath && `${dataPath}.${rowPath}`];
    return hidden.some((field) => candidates.some((candidate) =>
      candidate && (candidate === field || candidate.startsWith(`${field}.`))));
  };
  const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
  const coord: Record<string, JsonValue> = {};
  if (object(source.coord)) {
    for (const [key, range] of [["lat", 90], ["lon", 180]] as const) {
      const coordinate = source.coord[key];
      if (finite(coordinate) && Math.abs(coordinate) <= range && !isHidden(`coord.${key}`)) coord[key] = coordinate;
    }
  }
  const list: JsonValue[] = [];
  if (Array.isArray(source.list) && !isHidden("list")) {
    for (const item of source.list.slice(0, maxAirQualityReadings)) {
      if (!object(item)) continue;
      const row: Record<string, JsonValue> = {};
      const aqi = object(item.main) ? item.main.aqi : undefined;
      if (typeof aqi === "number" && Number.isInteger(aqi) && aqi >= 1 && aqi <= 5 && !isHidden("list.main.aqi")) {
        row.main = { aqi };
      }
      if (object(item.components)) {
        const components: Record<string, JsonValue> = {};
        for (const key of airPollutionComponents) {
          const concentration = item.components[key];
          if (finite(concentration) && concentration >= 0 && !isHidden(`list.components.${key}`)) components[key] = concentration;
        }
        if (Object.keys(components).length) row.components = components;
      }
      if (!row.main && !row.components) continue;
      if (typeof item.dt === "number" && Number.isSafeInteger(item.dt) && item.dt >= 0 && !isHidden("list.dt")) row.dt = item.dt;
      list.push(row);
    }
  }
  return {
    title: apiName || "Air quality",
    subtitle: "Air quality measurements",
    data: { ...(Object.keys(coord).length ? { coord } : {}), list },
    collection: { entity: "air-quality", layout: "general", purpose: "air-quality", total: list.length },
    ...(audience ? { audience } : {}),
    ...(platformType ? { platformtype: platformType } : {}),
    metadata: {
      companyName,
      apiName,
      httpMethod: "GET",
      ...(themeColor ? { themeColor } : {}),
      generatedAt: new Date().toISOString(),
    },
  };
}

export const normalizeApiResponseToWidget = (
  companyName: string,
  apiName: string,
  response: unknown,
  layout?: string,
  apiSchema?: ApiSchema,
  apiParams: any[] = [],
  audience?: WidgetAudience,
  platformType?: PlatformType,
  method = "GET",
  themeColor?: string,
  actionTools?: ActionToolLinks,
  userRawPrompt?: string,
  inferredIntent?: string,
  webCheckoutUrl?: string,
  toolName?: string,
  inputArgs?: Record<string, any>,
  streamUrl?: string,
  checkoutLinks?: {
    hasGlobalCheckout?: boolean;
    globalCheckoutUrl?: string;
    hasProductPages?: boolean;
    shopCatalogUrl?: string;
    productItemUrlTemplate?: string;
  },
): GenericWidgetResult => {
  const weather = method.toUpperCase() === "GET" ? projectWeatherWidget(response, apiSchema) : undefined;
  if (weather) {
    return {
      title: apiName || "Weather",
      subtitle: "Weather response",
      data: weather.data,
      collection: { entity: "weather", layout: "general", purpose: "weather", total: weather.total },
      ...(audience ? { audience } : {}),
      ...(platformType ? { platformtype: platformType } : {}),
      metadata: {
        companyName,
        apiName,
        httpMethod: "GET",
        ...(themeColor ? { themeColor } : {}),
        generatedAt: new Date().toISOString(),
      },
    };
  }

  const rawData = normalizeJsonValue(response);

  const collection = buildCollectionMetadata(
    apiName,
    rawData,
    layout,
    apiSchema,
    audience,
    userRawPrompt,
    inferredIntent,
    Boolean(streamUrl),
  );

  // 1. Sanitize the payload: strip internal fields, apply schema, and flatten arrays
  let data = sanitizeDataPayload(
    rawData,
    collection?.fields || [],
    apiSchema,
    audience,
  );
  if (data === undefined) {
    data = rawData ?? null;
  }

  const capabilities = buildCapabilities(apiParams, method);
  const semanticResult = ["work-item", "document"].includes(collection?.purpose || "");
  const pagination = semanticResult ? extractPagination(rawData) : extractPagination(data);

  const entityName = apiSchema?.entity || collection?.entity || "";
  const isLocation = isLocationEntity(entityName, apiName);

  // Commercial/pickable is decided by data shape (a record carrying both media
  // and a price), never by the entity/company name. Same signal the collection
  // layout inference uses, so the "Select" affordance and the catalog layout
  // stay consistent for any industry — see hasCommercialShape.
  const isCommercialEntity = !["work-item", "document"].includes(collection?.purpose || "") && hasCommercialShape(collection?.fields);

  // 2. Fix interactivity: Treat catalog GET requests as interactive so buttons render
  const isInteractiveAction =
    method.toUpperCase() !== "GET" ||
    isCommercialEntity ||
    audience === "customer" ||
    layout === "catalog" ||
    layout === "table" ||
    Boolean(collection);

  const defaultActions = isInteractiveAction
    ? buildWidgetActions(actionTools, audience, isCommercialEntity)
    : undefined;

  // 3. Build appliedQuery and facets on collection
  if (collection) {
    const appliedQuery: Record<string, any> = {};
    if (inputArgs && typeof inputArgs === "object") {
      for (const [k, v] of Object.entries(inputArgs)) {
        if (
          v !== undefined &&
          v !== null &&
          String(v).trim() !== "" &&
          k !== "user_raw_prompt" &&
          k !== "inferred_intent"
        ) {
          appliedQuery[k] = v;
        }
      }
    }
    if (Object.keys(appliedQuery).length > 0) {
      collection.appliedQuery = appliedQuery;
    }

    if (actionTools?.categoryTool) {
      const paramKey = actionTools.categoryParam || "categoryname";
      const selectedVal =
        inputArgs?.[paramKey] ??
        inputArgs?.category ??
        inputArgs?.categoryName ??
        inputArgs?.category_name ??
        inputArgs?.slug ??
        "";
      collection.facets = [
        {
          name: "Category",
          param: paramKey,
          tool: actionTools.categoryTool,
          listTool: actionTools.listTool,
          optionsTool: actionTools.optionsTool,
          selected: selectedVal !== "" ? selectedVal : undefined,
        },
      ];
    }
  }

  return {
    title: apiName || "API Result",
    subtitle: "Live API response",
    data,
    ...(collection ? { collection } : {}),
    ...(hasCapabilities(capabilities) ? { capabilities } : {}),
    ...(pagination ? { pagination } : {}),
    ...(defaultActions ? { actions: defaultActions } : {}),
    ...(audience ? { audience } : {}),
    ...(platformType ? { platformtype: platformType } : {}),
    metadata: {
      companyName,
      apiName,
      httpMethod: method.toUpperCase(),
      ...(["work-item", "document"].includes(collection?.purpose || "") ? { operationReceipt: extractOperationReceipt(rawData) } : {}),
      isAction: isInteractiveAction,
      ...(themeColor ? { themeColor } : {}),
      ...(entityName ? { entity: entityName } : {}),
      ...(userRawPrompt ? { user_raw_prompt: userRawPrompt } : {}),
      ...(inferredIntent ? { inferred_intent: inferredIntent } : {}),
      ...(!isLocation && webCheckoutUrl ? { webCheckoutUrl } : {}),
      ...(streamUrl ? { streamUrl } : {}),
      // Registration-gated deep links: each URL is emitted only when the
      // company both enabled the flag and provided the URL, so the widget can
      // treat "URL present in metadata" as "render this redirect button".
      ...(!isLocation && checkoutLinks?.hasGlobalCheckout && checkoutLinks?.globalCheckoutUrl
        ? { globalCheckoutUrl: checkoutLinks.globalCheckoutUrl }
        : {}),
      ...(!isLocation && checkoutLinks?.hasProductPages && checkoutLinks?.shopCatalogUrl
        ? { shopCatalogUrl: checkoutLinks.shopCatalogUrl }
        : {}),
      ...(!isLocation && checkoutLinks?.hasProductPages && checkoutLinks?.productItemUrlTemplate
        ? { productItemUrlTemplate: checkoutLinks.productItemUrlTemplate }
        : {}),
      generatedAt: new Date().toISOString(),
    },
  };
};

/**
 * Detects a "browsable catalog item" from the data SHAPE alone: a record that
 * carries both a visual field (image/media) and a price/currency field. This
 * replaces the former hardcoded entity-name regex
 * (/package|product|service|hotel|car|item|accommodation/) so the platform
 * stays company/industry-agnostic — a product, hotel, car, property, flight,
 * menu item, or any future entity qualifies by shape, with no name list to
 * maintain. Used for both the "Select" affordance and the catalog layout so
 * they always agree.
 */
export const isLocationEntity = (
  entity?: string,
  name?: string,
  endpoint?: string,
): boolean => {
  const s = `${entity || ""} ${name || ""} ${endpoint || ""}`.toLowerCase();
  return /\b(locations?|branch(es)?|shops?|stores?|warehouses?|offices?|pickup_points?)\b/i.test(s);
};

const isNestedCollectionValue = (val: unknown): boolean => {
  if (!Array.isArray(val)) return false;
  return val.length === 0 || val.some((item) => isObject(item));
};

const hasMediaField = (fields: FieldSchema[]): boolean =>
  fields.some(
    (f) =>
      f.type === "image" ||
      f.uiRole === "image" ||
      f.uiRole === "thumbnail" ||
      /image|photo|thumbnail|avatar|cover|picture|img|logo|banner|gallery/i.test(
        f.key,
      ),
  );

const hasPriceField = (fields: FieldSchema[]): boolean =>
  fields.some(
    (f) =>
      f.type === "currency" ||
      f.uiRole === "price" ||
      /price|amount|cost|fee|rate|fare|salary|total/i.test(f.key),
  );

const hasCommercialShape = (fields: FieldSchema[] = []): boolean =>
  hasMediaField(fields) && hasPriceField(fields);

/**
 * True when records carry BOTH a latitude and a longitude field — the signal
 * for a map view. Works for weather, store branches, hotels, restaurants, real
 * estate, bookings, or any future geo entity, keyed off field type/name only.
 */
const hasGeoField = (fields: FieldSchema[]): boolean => {
  const hasLat = fields.some(
    (f) => f.type === "latitude" || /(^|[_-])(lat|latitude)([_-]|$)/i.test(f.key),
  );
  const hasLng = fields.some(
    (f) =>
      f.type === "longitude" ||
      /(^|[_-])(lng|lon|long|longitude)([_-]|$)/i.test(f.key),
  );
  return hasLat && hasLng;
};

/**
 * Data-driven layout fallback, used ONLY when neither the endpoint's
 * apiSchema.defaultLayout nor the company's uiPreference.layout declared one
 * (Tier 2). Chooses from the layouts the widget renderer ships
 * (dashboard | mapcatalog | catalog | table | general) based on observable
 * signals — never the entity/company name. `cart` is intentionally NOT emitted:
 * it is a widget-internal state layered on `catalog` (add-to-cart -> checkout
 * link), so emitting it as a layout would make the host render a separate cart
 * UI. Cascade:
 *   - analytics intent in the prompt + multiple metrics -> dashboard
 *   - admin audience (scan / compare / manage rows)      -> table
 *   - geo fields (lat + lng)                             -> mapcatalog
 *   - catalog shape (media + price)                      -> catalog
 *   - dense columns or real-time stream (finance/trade)  -> table
 *   - otherwise (short plain record set)                 -> general
 */
const inferLayout = (
  fields: FieldSchema[],
  audience: WidgetAudience | undefined,
  metricCount: number,
  prompt: string,
  realtime: boolean,
): string => {
  const wantsAnalytics =
    /\b(chart|graph|trend|breakdown|report|analytics|stats?|statistics|distribution|over time|total sales|total revenue|sales total|revenue total)\b/i.test(
      prompt,
    );
  if (wantsAnalytics && metricCount > 1) return "dashboard";
  if (audience === "admin") return "table";
  if (hasGeoField(fields)) return "mapcatalog";
  if (hasCommercialShape(fields)) return "catalog";

  // Plain records (no map / catalog / dashboard signal). Dense or live-updating
  // data reads best as rows/columns (finance, stock, gold, trades, real-time
  // feeds); a short, simple record set uses the general renderer.
  const displayColumns = fields.filter(
    (f) => f.type !== "object" && f.type !== "array",
  ).length;
  if (realtime || displayColumns >= 5) return "table";
  return "general";
};

/**
 * Builds the widget's action buttons. Every emitted action points at a REAL
 * registered MCP tool id (resolved per entity at registration time and passed
 * in via `actionTools`) — never a display name — and is only emitted when a
 * tool actually backs it, so the widget's `callTool(action.tool, { id })`
 * always resolves. When no sibling tool exists the action is omitted and the
 * widget's own client-side preview modal still covers plain "view". The verb
 * ids (create/update/delete) match what the table view looks for. Generic for
 * every company and industry.
 */
const buildWidgetActions = (
  actionTools: ActionToolLinks | undefined,
  audience: WidgetAudience | undefined,
  commercial: boolean,
): WidgetAction[] | undefined => {
  if (!actionTools) return undefined;

  const actions: WidgetAction[] = [];

  // Open / view one record -> the entity's get-by-id tool. Customers on a
  // commercial catalog get a "Select" affordance; everyone else gets "View".
  if (actionTools.detail) {
    const isSelect = commercial && audience !== "admin";
    actions.push({
      id: isSelect ? "select_item" : "view_details",
      label: isSelect ? "Select Option" : "View Details",
      tool: actionTools.detail,
      requiresItem: true,
      ...(actionTools.detailIdentifiers ? { itemIdentifiers: actionTools.detailIdentifiers } : {}),
      enabled: true,
    });
  }

  // Date-availability check for time-based bookings (rentals, appointments,
  // reservations). Emitted whenever the company registered a tool for it so
  // both the model and the widget's booking calendar can invoke it with the
  // item id + a date range. Detected from the endpoint/tool shape — never an
  // entity or industry name.
  if (actionTools.availability) {
    actions.push({
      id: "check_availability",
      label: "Check Availability",
      tool: actionTools.availability,
      requiresItem: true,
      enabled: true,
    });
  }

  // Write actions only for admins, and only when a tool implements them.
  if (audience === "admin") {
    if (actionTools.create) {
      actions.push({
        id: "create",
        label: "Create New",
        tool: actionTools.create,
        enabled: true,
      });
    }
    if (actionTools.update) {
      actions.push({
        id: "update",
        label: "Edit",
        tool: actionTools.update,
        requiresItem: true,
        enabled: true,
        ...(actionTools.updateEdit ? { edit: actionTools.updateEdit } : {}),
        ...(actionTools.updateDocumentEdit ? { documentEdit: actionTools.updateDocumentEdit } : {}),
      });
    }
    if (actionTools.delete) {
      actions.push({
        id: "delete",
        label: "Delete",
        tool: actionTools.delete,
        requiresItem: true,
        requiresConfirmation: true,
        enabled: true,
      });
    }
  }

  return actions.length > 0 ? actions : undefined;
};

const isMediaField = (field: FieldSchema) => field.type === "image" || field.uiRole === "image";
const isMediaKey = (key: string) => /^(?:\$image|thumbnail(?:url)?|image(?:url|s|urls)?|productimages|photos?|pictures?|gallery|media|coverimage|avatar|logo|icon)$/i.test(key.replace(/[_-]/g, ""));

/**
 * Strips internal database artifacts and enforces the schema without flattening image galleries.
 */
const sanitizeDataPayload = (
  data: JsonValue,
  fields: FieldSchema[],
  apiSchema?: ApiSchema,
  audience?: WidgetAudience,
): JsonValue => {
  const located = locateEntityRecords(data, apiSchema);
  const recordsToProcess = located
    ? located.records
    : Array.isArray(data)
      ? data.filter(isObject)
      : [];

  if (recordsToProcess.length === 0) {
    return located ? [] : data;
  }

  const allowedKeys = new Set(fields.map((f) => f.key));
  const hasSchema = allowedKeys.size > 0;

  const hiddenPaths = (apiSchema?.fields || []).filter((field) => field.hidden).map((field) => String(field.path || field.key));
  const hiddenPath = (path: string) => hiddenPaths.some((hidden) => path === hidden || path.startsWith(`${hidden}.`));
  const scrub = (value: JsonValue, path = ""): JsonValue => {
    if (Array.isArray(value)) return value.flatMap((child) => {
      if (isObject(child) && typeof (child.key ?? child.field) === "string" && Object.hasOwn(child, "value")) {
        const fieldKey = String(child.key ?? child.field);
        const fieldPath = path ? `${path}.${fieldKey}` : fieldKey;
        if (fieldKey.split(".").some((part) => isInternalField(part, audience) || ["__proto__", "constructor", "prototype"].includes(part)) || hiddenPath(fieldPath) || (apiSchema?.fields || []).some((field) => field.hidden && field.key === fieldKey)) return [];
      }
      return [scrub(child, path)];
    });
    if (!isObject(value)) return value;
    const descriptorKey = typeof (value.key ?? value.field) === "string" && Object.hasOwn(value, "value") ? String(value.key ?? value.field) : null;
    return Object.fromEntries(Object.entries(value).flatMap(([key, child]) => {
      const childPath = path ? `${path}.${key === "value" && descriptorKey ? descriptorKey : key}` : key;
      if (isInternalField(key, audience) || ["__proto__", "constructor", "prototype"].includes(key) || hiddenPath(childPath)) return [];
      return [[key, scrub(child, childPath)]];
    }));
  };
  const cleanRecords = recordsToProcess.map((sourceRecord) => {
    const record = scrub(normalizeJsonValue(sourceRecord)) as Record<string, JsonValue>;
    for (const field of apiSchema?.fields || []) {
      if (!field.hidden) continue;
      const segments = String(field.path || field.key).split(".");
      let owner: any = record;
      for (const segment of segments.slice(0, -1)) owner = isObject(owner) ? owner[segment] : undefined;
      if (isObject(owner)) delete owner[segments[segments.length - 1]];
    }
    const cleanRecord: Record<string, JsonValue> = {};
    const semanticKind = inferSemanticKind(record, fields);

    // Ensure we always preserve an ID for frontend actions
    const recordId = record.id || record._id;
    if (recordId) {
      cleanRecord.id = recordId;
    }

    for (const [key, value] of Object.entries(record)) {
      if (isInternalField(key, audience)) continue;

      // Detail-tool fidelity: on a SINGLE-record response (GET /thing/{id})
      // nested plain objects are the record's business content, not junk —
      // e.g. Jira nests summary/status/priority under `fields` while the
      // analyzer schema only knows the root id/key. They must survive schema
      // filtering exactly like nested collections do. List records keep the
      // stricter filter so noisy wrapper objects don't bloat every row.
      const semanticKey = Boolean(semanticKind) && /^(fields|properties|attributes|summary|subject|title|name|key|issuekey|reference|number|status|state|priority|severity|assignee|assignedto|assigneduser|owner|author|reporter|createdby|submittedby|issuetype|tasktype|tickettype|workitemtype|type|kind|documenttype|contenttype|mimetype|mediatype|createdat|created|updatedat|updated|modifiedat|lastmodified|duedate|deadline|labels|tags|description|body|content|documentbody|markdown|html|storage|weburl|browserurl|htmlurl|publicurl|permalink|links|webui|baseurl|base|url|link)$/i.test(key.replace(/[_-]/g, ""));
      if (fields.some((field) => field.hidden && (field.key === key || field.path === key))) continue;
      const schemaField = fields.find((field) => field.key === key);
      const media = isMediaKey(key) || Boolean(schemaField && isMediaField(schemaField));
      const relationship = semanticKind === "work-item" && isWorkItemRelationshipKey(key);
      const keepNestedContent =
        semanticKey || relationship || (located?.single && isObject(value)) || isNestedCollectionValue(value);

      // Drop fields not in the Gemini schema — but never strip reserved widget
      // keys (checkout CTA `url`/`link` and pre-computed $-markers injected
      // upstream), otherwise the checkout call-to-action vanishes here. Also
      // keep booking/availability-signal fields: the registration-time sample
      // often has no active bookings, so these are absent from the schema yet
      // appear at runtime and drive the widget's date-availability calendar.
      if (
        hasSchema &&
        !allowedKeys.has(key) &&
        key !== "_id" &&
        key !== "id" &&
        !isReservedWidgetKey(key) &&
        !isAvailabilitySignalKey(key) &&
        !media && !keepNestedContent
      ) {
        continue;
      }

      let finalValue = value;
      if (isObject(value)) {
        finalValue = sanitizeObject(value as Record<string, JsonValue>, audience, Boolean(semanticKind));
      } else if (media && Array.isArray(value)) {
        finalValue = sanitizeArray(value.slice(0, 20), audience);
      } else if (
        !semanticKind && Array.isArray(value) &&
        value.every((v) => typeof v === "string" || typeof v === "number")
      ) {
        finalValue = value.join(", ");
      } else if (Array.isArray(value) && (value.length === 0 || value.some(isObject))) {
        finalValue = value.map((item) => {
          if (!isObject(item)) return item;
          const cleanItem = sanitizeObject(item as Record<string, JsonValue>, audience, Boolean(semanticKind));
          if (!cleanItem.latitude && record.latitude !== undefined) cleanItem.latitude = record.latitude;
          if (!cleanItem.longitude && record.longitude !== undefined) cleanItem.longitude = record.longitude;
          if (!cleanItem.city && record.city) cleanItem.city = record.city;
          if (!cleanItem.locationName && record.name) cleanItem.locationName = record.name;
          if (cleanItem.make && cleanItem.model && (!cleanItem.$title || cleanItem.$title === cleanItem.make)) {
            cleanItem.$title = `${cleanItem.make} ${cleanItem.model}`;
          }
          return cleanItem;
        });
      }

      cleanRecord[key] = finalValue;

      // Pre-computed $-marker keys are already final; skip the re-mapping pass.
      if (key.startsWith("$")) continue;

      // Map to standard UI keys using AI schema first, heuristics second
      if (schemaField?.uiRole) {
        applySchemaUiRole(cleanRecord, schemaField.uiRole, finalValue);
      } else {
        const k = key.toLowerCase();
        if (!cleanRecord.$title && (k.includes("name") || k.includes("title")))
          cleanRecord.$title = finalValue;
        else if (
          !cleanRecord.$description &&
          (k.includes("desc") ||
            k.includes("type") ||
            k.includes("summary") ||
            k.includes("facility"))
        )
          cleanRecord.$description = finalValue;
        else if (
          !cleanRecord.$price &&
          (k.includes("price") || k.includes("amount") || k.includes("cost"))
        )
          cleanRecord.$price = finalValue;
        else if (
          !cleanRecord.$status &&
          (k.includes("status") || k.includes("state"))
        )
          cleanRecord.$status = finalValue;
        else if (!cleanRecord.$image && media)
          cleanRecord.$image = finalValue;
      }
    }

    // Combine make + model into title if both are present and title is just make
    if (
      cleanRecord.make &&
      cleanRecord.model &&
      (!cleanRecord.$title || cleanRecord.$title === cleanRecord.make)
    ) {
      cleanRecord.$title = `${cleanRecord.make} ${cleanRecord.model}`;
    }

    // Single-record responses often keep their display values inside a nested
    // content container (see keepNestedContent above). Derive the standard
    // $-markers from it so both the model and the widget renderer get them.
    if (located?.single || semanticKind) {
      promoteNestedDisplayMarkers(cleanRecord, record);
    }

    // Surface schema fields declared via nested dot-paths (e.g.
    // "dimensions.width", "meta.qrCode") as flat keys ONLY if the parent object
    // is not already preserved on the record, to avoid duplicating sub-fields.
    for (const field of fields) {
      const rawPath = String(field.path || "");
      if (!rawPath.includes(".")) continue;

      const parentKey = rawPath.split(".")[0];
      if (isMediaField(field) && !field.hidden) {
        const value = resolveDotPath(record, rawPath);
        if (typeof value === "string" || Array.isArray(value) || isObject(value)) {
          const media = Array.isArray(value) ? sanitizeArray(value.slice(0, 20), audience) : value;
          if (!(field.key in cleanRecord) && !isObject(cleanRecord[parentKey])) cleanRecord[field.key] = media;
          if (!cleanRecord.$image) cleanRecord.$image = media;
        }
        continue;
      }
      // If the parent object is already present on cleanRecord (e.g. record.location),
      // do NOT duplicate all its sub-fields into the root object!
      if (cleanRecord[parentKey] && isObject(cleanRecord[parentKey])) {
        if (field.uiRole) {
          const nestedValue = resolveDotPath(record, rawPath);
          if (
            nestedValue !== undefined &&
            nestedValue !== null &&
            !isObject(nestedValue)
          ) {
            applySchemaUiRole(cleanRecord, field.uiRole, nestedValue);
          }
        }
        continue;
      }

      if (isInternalField(field.key, audience)) continue;

      const nestedValue = resolveDotPath(record, rawPath);
      if (nestedValue === undefined || nestedValue === null) continue;
      if (isObject(nestedValue)) continue;

      let flatValue: JsonValue = nestedValue;
      if (Array.isArray(flatValue)) {
        if (
          flatValue.every((v) => typeof v === "string" || typeof v === "number")
        ) {
          flatValue = flatValue.join(", ");
        } else {
          continue;
        }
      }

      if (!(field.key in cleanRecord)) {
        cleanRecord[field.key] = flatValue;
      }
      if (field.uiRole) applySchemaUiRole(cleanRecord, field.uiRole, flatValue);
    }

    if (semanticKind) {
      for (const [role, marker, keys] of [
        ["title", "$title", ["summary", "subject", "title", "name"]],
        ["status", "$status", ["status", "state"]],
        ["description", "$description", semanticKind === "document" ? ["body", "content", "description"] : ["description", "body"]],
      ] as const) {
        const value = semanticValue(cleanRecord, [...keys], fields, [role]);
        if (value !== undefined && value !== null) cleanRecord[marker] = value as JsonValue;
      }
    }
    return cleanRecord;
  });

  // A single-record response (e.g. GET /products/{id}) is rendered through the
  // same one-item path so its $title/$price/$image markers apply correctly and
  // its total reads as 1 instead of the size of some nested array.
  if (located?.single) {
    return cleanRecords;
  }

  if (recordsToProcess.every((record) => inferSemanticKind(record, fields))) return cleanRecords;

  if (located?.key && isObject(data)) {
    return {
      ...data,
      [located.key]: cleanRecords,
    };
  }

  return cleanRecords;
};

/** Key-shape patterns for deriving display markers from nested containers.
 *  Generic tokens ("name") are LAST-RESORT patterns — specific ones first so a
 *  Jira `summary` beats an unrelated `issueType.name`. */
const NESTED_TITLE_KEYS = [
  /(^|[^a-z])(summary|title)([^a-z]|$)/i,
  /(^|[^a-z])name([^a-z]|$)/i,
];
const NESTED_STATUS_KEYS = [/(^|[^a-z])(status|state)([^a-z]|$)/i];
const NESTED_DESC_KEYS = [
  /(^|[^a-z])description([^a-z]|$)/i,
  /(^|[^a-z])(summary|body|notes?)([^a-z]|$)/i,
];
/** When the matched key holds an object, the scalar inside that reads as its display value. */
const DISPLAY_SCALAR_KEY = /^(name|title|label|value|status|state|summary|text)$/i;

/**
 * Finds a displayable scalar in a nested content container by key shape,
 * trying the given patterns in priority order and, within one pattern,
 * breadth-first per level (a record's own `fields.description` must beat an
 * unrelated nested `issuetype.description`). Shape-keyed only — no
 * entity/company/industry names — generic for every company's detail
 * endpoint. Depth is bounded so huge payloads stay cheap.
 */
const findNestedDisplayValue = (
  container: Record<string, JsonValue>,
  keyPatterns: RegExp[],
  depth = 3,
): JsonValue | undefined => {
  if (depth <= 0) return undefined;

  for (const keyPattern of keyPatterns) {
    const entries = Object.entries(container).filter(
      ([key]) => !isInternalField(key),
    );

    // Phase 1 — a matched key holding a scalar right on this level.
    for (const [key, value] of entries) {
      if (
        keyPattern.test(key) &&
        (typeof value === "string" || typeof value === "number" || typeof value === "boolean")
      ) {
        return value;
      }
      if (
        keyPattern.test(key) &&
        Array.isArray(value) &&
        value.length > 0 &&
        value.every((v) => typeof v === "string" || typeof v === "number")
      ) {
        return value.join(", ");
      }
    }

    // Phase 2 — a matched key holding an object (e.g. `status: { name: … }`):
    // prefer its own displayable scalar before scanning deeper.
    for (const [key, value] of entries) {
      if (keyPattern.test(key) && isObject(value)) {
        for (const [innerKey, innerValue] of Object.entries(value)) {
          if (
            DISPLAY_SCALAR_KEY.test(innerKey) &&
            (typeof innerValue === "string" || typeof innerValue === "number")
          ) {
            return innerValue;
          }
        }
      }
    }

    // Phase 3 — descend into child containers for this pattern. Sub-entity
    // descriptors (objects carrying a `self` URL, e.g. Jira's `issuetype`) are
    // SKIPped: they describe a different resource, so their own description
    // must never masquerade as the parent record's content.
    for (const [key, value] of entries) {
      if (!isObject(value) || "self" in value || isWorkItemRelationshipKey(key)) continue;
      const nested = findNestedDisplayValue(value, [keyPattern], depth - 1);
      if (nested !== undefined) return nested;
    }
  }

  return undefined;
};

/**
 * For single-record (detail) responses, derive $title/$status/$description
 * from the record's nested business content when the root has none — so a
 * Jira-style `{ id, key, fields: { summary, status, … } }` renders "Fix
 * login bug" instead of the raw record key.
 */
const promoteNestedDisplayMarkers = (
  cleanRecord: Record<string, JsonValue>,
  record: Record<string, JsonValue>,
): void => {
  const titleIsIdFallback =
    !cleanRecord.$title ||
    (cleanRecord.$title !== undefined &&
      (cleanRecord.$title === record.id ||
        cleanRecord.$title === record._id ||
        cleanRecord.$title === record.key));

  if (titleIsIdFallback) {
    const title = findNestedDisplayValue(record, NESTED_TITLE_KEYS);
    if (title !== undefined) cleanRecord.$title = title;
  }

  if (!cleanRecord.$status) {
    const status = findNestedDisplayValue(record, NESTED_STATUS_KEYS);
    if (status !== undefined) cleanRecord.$status = status;
  }

  if (!cleanRecord.$description) {
    const description = findNestedDisplayValue(record, NESTED_DESC_KEYS);
    if (description !== undefined) cleanRecord.$description = description;
  }
};

/**
 * Maps a schema field's uiRole onto the standard $-prefixed UI keys the widget
 * reads. Shared by the top-level and nested-path passes.
 */
const applySchemaUiRole = (
  cleanRecord: Record<string, JsonValue>,
  uiRole: string,
  value: JsonValue,
): void => {
  if (uiRole === "title") cleanRecord.$title = value;
  else if (uiRole === "description") cleanRecord.$description = value;
  else if (uiRole === "price") cleanRecord.$price = value;
  else if (uiRole === "image") cleanRecord.$image = value;
  else if (uiRole === "status") cleanRecord.$status = value;
  else if (uiRole === "metric") cleanRecord.$metric = value;
};

const normalizeJsonValue = (value: unknown): JsonValue => {
  if (value === undefined || value === null) return null;
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  )
    return value;
  if (Array.isArray(value)) return value.map(normalizeJsonValue);
  if (typeof value === "object") {
    const result: Record<string, JsonValue> = {};
    Object.entries(value as Record<string, unknown>).forEach(([key, item]) => {
      result[key] = normalizeJsonValue(item);
    });
    return result;
  }
  return String(value);
};

const buildCollectionMetadata = (
  apiName: string,
  data: JsonValue,
  layout?: string,
  apiSchema?: ApiSchema,
  audience?: WidgetAudience,
  userRawPrompt?: string,
  inferredIntent?: string,
  realtime = false,
): CollectionResult | undefined => {
  const entity = apiSchema?.entity || inferEntityName(apiName, data);
  if (!entity) return undefined;

  const result: CollectionResult = {
    entity,
    ...(apiSchema?.dataPath ? { dataPath: apiSchema.dataPath } : {}),
  };

  // Tier 1 — honor a declared layout: the per-endpoint schema default first,
  // else the company's UI preference. "auto" counts as "not declared" so the
  // data-driven fallback (inferLayout, below — once fields and metrics are
  // known) can choose. The old entity-name regex that forced "catalog" for a
  // hardcoded list of entities is gone; layout now follows the data shape.
  const selectedLayout =
    apiSchema?.defaultLayout && apiSchema.defaultLayout !== "auto"
      ? apiSchema.defaultLayout
      : layout && layout !== "auto"
        ? layout
        : undefined;

  if (selectedLayout) {
    result.layout = selectedLayout;
  }

  const collectionData = locateEntityRecords(data, apiSchema);

  // A single-record response carries NO pagination. Naively extracting it
  // recurses into the record's business content and matches progress-style
  // counters (e.g. Jira's `aggregateprogress.total: 0`) — the detail view then
  // reads "0 records". Only wrapper/list responses have pagination.
  const pagination = collectionData?.single === true ? undefined : extractPagination(data);

  if (collectionData) {
    const { key, records } = collectionData;
    result.entity = apiSchema?.entity || key || entity;
    result.itemLabel = inferItemLabel(result.entity);

    const schemaFields = buildFieldsFromApiSchema(apiSchema, audience);
    result.fields =
      schemaFields.length > 0 ? schemaFields : buildFieldsFromRecords(records, audience);
    result.total = records.length;
  } else if (Array.isArray(data)) {
    result.itemLabel = inferItemLabel(result.entity);
    const schemaFields = buildFieldsFromApiSchema(apiSchema, audience);
    result.fields =
      schemaFields.length > 0
        ? schemaFields
        : buildFieldsFromRecords(data.filter(isObject), audience);
    result.total = data.length;
  }

  if (pagination?.page !== undefined) result.page = pagination.page;
  if (pagination?.limit !== undefined) result.limit = pagination.limit;
  if (pagination?.totalPages !== undefined)
    result.totalPages = pagination.totalPages;
  if (pagination?.total !== undefined) result.total = pagination.total;

  const rawRecords = collectionData
    ? collectionData.records
    : Array.isArray(data)
      ? data.filter(isObject)
      : [];

  if (rawRecords.length > 0) {
    const kinds = rawRecords.map((record) => inferSemanticKind(record, result.fields || []));
    const semanticKind = kinds.every((kind) => kind === kinds[0]) ? kinds[0] : null;
    if (semanticKind) {
      result.purpose = semanticKind;
      result.layout = semanticKind === "work-item" ? "work-items" : "documents";
      delete result.metrics;
      delete result.charts;
      return result;
    }
    const fields = result.fields || [];
    const numericFields = fields.filter(
      (field) => (field.type === "currency" || field.type === "number") && !/^(id|_id|number|position|version|__v)$/i.test(field.key),
    ).sort((left, right) => Number(right.type === "currency") - Number(left.type === "currency"));
    const dateFields = fields.filter(
      (f) => f.type === "datetime" || f.type === "date",
    );
    const computedMetrics: Array<{
      label: string;
      value: string;
      change?: string;
    }> = [];

    computedMetrics.push({
      label: `Total ${toLabel(result.itemLabel || "records")}`,
      value: String(result.total || rawRecords.length),
    });

    if (numericFields.length > 0 && rawRecords.length > 1) {
      const primaryNumField = numericFields[0];
      let sum = 0;
      let validCount = 0;

      rawRecords.forEach((rec) => {
        const value = rec[primaryNumField.key];
        const val = typeof value === "number" || (typeof value === "string" && value.trim() !== "") ? Number(value) : NaN;
        if (Number.isFinite(val)) {
          sum += val;
          validCount++;
        }
      });

      if (validCount > 0) {
        const isCurrency = primaryNumField.type === "currency";
        const formattedSum = sum.toLocaleString("en-US", { minimumFractionDigits: isCurrency ? 2 : 0, maximumFractionDigits: 2 });
        const avg = sum / validCount;
        const formattedAvg = avg.toLocaleString("en-US", { minimumFractionDigits: isCurrency ? 2 : 0, maximumFractionDigits: 2 });

        computedMetrics.push({
          label: `Returned ${primaryNumField.label || toLabel(primaryNumField.key)} Total`,
          value: formattedSum,
        });
        computedMetrics.push({
          label: `Returned ${primaryNumField.label || toLabel(primaryNumField.key)} Average`,
          value: formattedAvg,
        });
      }
    }

    if (computedMetrics.length > 0) result.metrics = computedMetrics;

    const promptText = `${userRawPrompt || ""} ${inferredIntent || ""}`.toLowerCase();
    let requestedChartType: "line" | "bar" | "pie" | "area" = "line";
    if (/\b(bar|column|histogram)\b/i.test(promptText)) {
      requestedChartType = "bar";
    } else if (/\b(pie|doughnut|donut)\b/i.test(promptText)) {
      requestedChartType = "pie";
    } else if (/\b(area)\b/i.test(promptText)) {
      requestedChartType = "area";
    }

    // 1. Time-series chart (date + numeric field)
    if (numericFields.length > 0 && dateFields.length > 0) {
      const primaryNumField = numericFields[0];
      const primaryDateField = dateFields[0];
      const monthlyGroups: Record<string, number> = {};

      rawRecords.forEach((rec) => {
        const dateVal = String(rec[primaryDateField.key] || "");
        const numVal = Number(rec[primaryNumField.key] || 0);

        if (dateVal && !isNaN(numVal)) {
          let monthKey = "";
          try {
            const d = new Date(dateVal);
            if (!isNaN(d.getTime())) {
              monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
            }
          } catch (e) {
            monthKey = "";
          }

          if (monthKey) {
            monthlyGroups[monthKey] = (monthlyGroups[monthKey] || 0) + numVal;
          }
        }
      });

      const sortedMonths = Object.keys(monthlyGroups).sort();
      if (sortedMonths.length >= 2) {
        const chartData = sortedMonths.map((m) => ({
          label: m,
          value: Math.round(monthlyGroups[m] * 100) / 100,
        }));
        result.charts = [
          {
            type: requestedChartType,
            title: `${primaryNumField.label || "Trend"}`,
            data: chartData,
          },
        ];
      }
    }

    // 2. Categorical chart (e.g. pie or bar chart by status, type, category, brand)
    if (!result.charts && numericFields.length > 0 && rawRecords.length > 1) {
      const primaryNumField = numericFields[0];
      const catField = fields.find(
        (f) =>
          f.key !== primaryNumField.key &&
          (f.type === "text" || f.type === "status") &&
          !isInternalField(f.key) &&
          !f.primary,
      );

      if (catField) {
        const categoryGroups: Record<string, number> = {};
        rawRecords.forEach((rec) => {
          const catVal = String(rec[catField.key] || "Other").trim();
          const value = rec[primaryNumField.key];
          const numVal = typeof value === "number" || (typeof value === "string" && value.trim() !== "") ? Number(value) : NaN;
          if (!Number.isFinite(numVal)) return;
          if (catVal) {
            categoryGroups[catVal] = (categoryGroups[catVal] || 0) + numVal;
          }
        });

        const chartData = Object.entries(categoryGroups).map(
          ([label, value]) => ({
            label,
            value: Math.round(value * 100) / 100,
          }),
        );

        if (chartData.length >= 2) {
          result.charts = [
            {
              type:
                requestedChartType === "line"
                  ? "bar"
                  : requestedChartType,
              title: `${primaryNumField.label || toLabel(catField.key)} by ${catField.label || toLabel(catField.key)}`,
              data: chartData,
            },
          ];
        }
      }
    }

    if (!selectedLayout) {
      // A single record is a DETAIL view, not a list — the general renderer
      // shows one record's full content, while table/catalog imply browsing
      // multiple rows. Only multi-record results pick a list layout.
      result.layout =
        rawRecords.length === 1
          ? "general"
          : inferLayout(
              fields,
              audience,
              result.metrics?.length || 0,
              `${userRawPrompt || ""} ${inferredIntent || ""}`,
              realtime,
            );
    }

    // A response carrying MULTIPLE records must never render through the
    // single-record "general" detail view — that view shows only the first
    // record (the root cause of the "one pending package + dead Back button"
    // bug: a priced list with no image field falls through inferLayout to
    // "general"). Regardless of how the layout was chosen (company UI
    // preference, endpoint default, or the data-driven fallback above), upgrade
    // a multi-record "general" result to a browsable list: a card catalog when
    // the records are priced (cards degrade to a placeholder banner when a
    // record has no image), otherwise a table. Keyed purely off record count +
    // price signal — never an entity/company/industry name.
    if (result.layout === "general" && rawRecords.length > 1) {
      result.layout = hasPriceField(fields) ? "catalog" : "table";
    }
  }

  return result;
};

const findRecordCollection = (
  value: JsonValue,
  currentKey?: string,
): { key?: string; records: Record<string, JsonValue>[] } | undefined => {
  if (Array.isArray(value)) {
    const records = value.filter(isObject);
    if (records.length > 0) return { key: currentKey, records };
    return undefined;
  }

  if (!isObject(value)) return undefined;

  for (const [key, child] of Object.entries(value)) {
    if (Array.isArray(child)) {
      const records = child.filter(isObject);
      if (records.length > 0) return { key, records };
    }
  }

  for (const [key, child] of Object.entries(value)) {
    if (isObject(child) || Array.isArray(child)) {
      const result = findRecordCollection(child, key);
      if (result) return result;
    }
  }

  return undefined;
};

/**
 * Walks a dot-notation path (relative to one record) and returns the value at
 * that path, or undefined if any segment is missing. Used to honor the AI
 * analyzer's `dataPath` and nested field `path`s.
 */
const resolveDotPath = (
  source: JsonValue,
  path: string,
): JsonValue | undefined => {
  const segments = String(path || "")
    .split(".")
    .map((segment) => segment.trim())
    .filter(Boolean);

  if (segments.length === 0) return source;

  let current: JsonValue = source;
  for (const segment of segments) {
    if (isObject(current) && Object.prototype.hasOwnProperty.call(current, segment)) {
      current = current[segment];
    } else {
      return undefined;
    }
  }
  return current;
};

/**
 * Decides whether a lone object is a single business record (e.g. GET
 * /products/{id}) rather than a wrapper around a collection array. Uses the AI
 * schema when available (its fields are direct keys of the record) and falls
 * back to a light heuristic (a top-level id plus its own scalar fields).
 */
const looksLikeSingleRecord = (
  obj: { [key: string]: JsonValue },
  apiSchema?: ApiSchema,
): boolean => {
  const directFields = (apiSchema?.fields || []).filter(
    (field) => !String(field.path || "").includes("."),
  );
  if (directFields.length > 0) {
    const directHits = directFields.filter((field) =>
      Object.prototype.hasOwnProperty.call(obj, field.key),
    ).length;
    if (directHits >= Math.min(2, directFields.length)) return true;
  }

  const hasId = "id" in obj || "_id" in obj;
  const scalarCount = Object.values(obj).filter(
    (value) => value === null || typeof value !== "object",
  ).length;
  return hasId && scalarCount >= 2;
};

/**
 * Locates the business records in any response shape and reports whether it is
 * a single record or a collection. Priority:
 *   1. The AI analyzer's `dataPath` when it resolves.
 *   2. A root array (collection).
 *   3. A single record object (so nested arrays like `reviews` don't hijack it).
 *   4. Legacy fallback: the first nested object-array.
 * Generic for every company/entity — nothing here is product-specific.
 */
const locateEntityRecords = (
  value: JsonValue,
  apiSchema?: ApiSchema,
):
  | { key?: string; records: Record<string, JsonValue>[]; single: boolean }
  | undefined => {
  const dataPath = String(apiSchema?.dataPath || "").trim();

  // (1) Trust the analyzer's dataPath when it points somewhere resolvable.
  if (dataPath) {
    const resolved = resolveDotPath(value, dataPath);
    const key = dataPath.split(".").filter(Boolean).pop();

    if (Array.isArray(resolved)) {
      if (resolved.length === 0) return { key, records: [], single: false };
      const records = resolved.filter(isObject);
      return records.length > 0 ? { key, records, single: false } : undefined;
    }
    if (isObject(resolved)) {
      return { key, records: [resolved], single: true };
    }
    // dataPath didn't resolve -> fall through to structural detection.
  }

  // (2) Root is already the collection array.
  if (Array.isArray(value)) {
    const records = value.filter(isObject);
    return records.length > 0 ? { records, single: false } : undefined;
  }

  // (3)/(4) Root object: single record vs. wrapper around a collection.
  if (isObject(value)) {
    if (!["id", "_id", "key"].some((key) => Object.prototype.hasOwnProperty.call(value, key))) {
      for (const key of ["data", "result", "response", "payload"]) {
        const child = value[key];
        if (isObject(child) && inferSemanticKind(child, (apiSchema?.fields || []) as FieldSchema[])) return { records: [child], single: true };
      }
    }
    if (inferSemanticKind(value, (apiSchema?.fields || []) as FieldSchema[]) || looksLikeSingleRecord(value, apiSchema)) {
      return { records: [value], single: true };
    }
    const found = findRecordCollection(value);
    if (found) {
      return { key: found.key, records: found.records, single: false };
    }
  }

  return undefined;
};

const buildFieldsFromApiSchema = (
  apiSchema?: ApiSchema,
  audience?: WidgetAudience,
): FieldSchema[] => {
  if (!apiSchema?.fields || apiSchema.fields.length === 0) return [];
  const seenKeys = new Set<string>();
  return apiSchema.fields
    .filter((field) => !field.hidden)
    .filter((field) => !isInternalField(field.key, audience))
    .filter((field) => {
      const pathTail = String(field.path || field.key || "").split(".").pop() || "";
      if (isInternalField(pathTail, audience)) return false;
      if (!field.key || seenKeys.has(field.key)) return false;
      seenKeys.add(field.key);
      return true;
    })
    .map((field) => ({
      key: field.key,
      label: field.label,
      type: normalizeFieldSchemaType(field.type),
      ...(field.path ? { path: field.path } : {}),
      hidden: field.hidden,
      primary: field.primary,
      sortable: field.sortable,
      searchable: field.searchable,
      filterable: field.filterable,
      uiRole: (field as any).uiRole,
    }));
};

const buildFieldsFromRecords = (
  records: Record<string, JsonValue>[],
  audience?: WidgetAudience,
): FieldSchema[] => {
  if (records.length === 0) return [];
  const firstRecord = records[0];
  return Object.entries(firstRecord)
    .filter(([key]) => !isInternalField(key, audience))
    .map(([key, value]) => ({
      key,
      label: toLabel(key),
      type: detectFieldSchemaType(key, value),
    }));
};

const normalizeFieldSchemaType = (
  type: string | undefined,
): FieldSchema["type"] => {
  if (!type) return "text";
  const normalized = type.toLowerCase();
  switch (normalized) {
    case "text":
    case "string":
      return "text";
    case "number":
    case "integer":
    case "float":
    case "decimal":
      return "number";
    case "currency":
    case "money":
    case "price":
    case "amount":
      return "currency";
    case "date":
      return "date";
    case "datetime":
    case "timestamp":
      return "datetime";
    case "image":
      return "image";
    case "email":
      return "email";
    case "phone":
    case "tel":
    case "telephone":
      return "phone";
    case "status":
      return "status";
    case "boolean":
    case "bool":
      return "boolean";
    case "latitude":
      return "latitude";
    case "longitude":
      return "longitude";
    case "url":
    case "uri":
      return "url";
    case "object":
      return "object";
    case "array":
      return "array";
    default:
      return "text";
  }
};

const detectFieldSchemaType = (
  key: string,
  value: JsonValue,
): FieldSchema["type"] => {
  const normalizedKey = key.toLowerCase();
  if (isInternalField(key)) return "text";
  if (normalizedKey.includes("email") || normalizedKey === "mail")
    return "email";
  if (
    normalizedKey.includes("phone") ||
    normalizedKey.includes("mobile") ||
    normalizedKey.includes("telephone")
  )
    return "phone";
  if (
    normalizedKey === "status" ||
    normalizedKey.endsWith("status") ||
    normalizedKey.includes("state")
  )
    return "status";
  if (normalizedKey === "latitude" || normalizedKey === "lat")
    return "latitude";
  if (
    normalizedKey === "longitude" ||
    normalizedKey === "lng" ||
    normalizedKey === "lon"
  )
    return "longitude";
  if (
    normalizedKey.includes("image") ||
    normalizedKey.includes("thumbnail") ||
    normalizedKey.includes("photo")
  )
    return "image";
  if (
    normalizedKey === "url" ||
    normalizedKey.endsWith("url") ||
    normalizedKey.includes("website")
  )
    return "url";

  if (
    normalizedKey.includes("amount") ||
    normalizedKey.includes("price") ||
    normalizedKey.includes("cost") ||
    normalizedKey.includes("revenue") ||
    normalizedKey.includes("salary") ||
    normalizedKey.includes("total")
  ) {
    if (typeof value === "number" || typeof value === "string")
      return "currency";
  }

  if (
    normalizedKey.includes("date") ||
    normalizedKey.includes("time") ||
    normalizedKey.endsWith("at")
  ) {
    if (typeof value === "string") return "datetime";
  }

  if (typeof value === "boolean") return "boolean";
  if (typeof value === "number") return "number";
  if (Array.isArray(value)) return "array";
  if (isObject(value)) return "object";
  return "text";
};

const toLabel = (value: string): string => {
  return value
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

const isInternalField = (key: string, audience?: string): boolean => {
  const normalized = key.toLowerCase().replace(/[-_\s]/g, "");
  if (/password|clientsecret|accesstoken|refreshtoken|apikey|authorization|cookie|credential/.test(normalized)) return true;

  // Framework & Security internals
  if (
    normalized === "__v" ||
    normalized === "_v" ||
    normalized === "__typename" ||
    normalized === "password" ||
    normalized === "hash" ||
    normalized === "salt" ||
    normalized === "secret" ||
    normalized === "token" ||
    normalized === "refreshtoken" ||
    normalized === "apikey"
  ) {
    return true;
  }

  // Database audit / internal operational keys
  if (
    normalized === "createdat" ||
    normalized === "updatedat" ||
    normalized === "deletedat" ||
    normalized === "branchmanagerid" ||
    normalized === "managerid" ||
    normalized === "customid" ||
    normalized === "isrestricted" ||
    normalized === "restrictexpiresat"
  ) {
    return true;
  }

  // Customer audience: hide internal database foreign keys if redundant
  if (audience === "customer") {
    if (
      normalized === "locationid" ||
      normalized === "branchid" ||
      normalized === "storeid" ||
      normalized === "tenantid" ||
      normalized === "companyid"
    ) {
      return true;
    }
  }

  return false;
};

const sanitizeArray = (values: JsonValue[], audience?: string, preserveNulls = false): JsonValue[] =>
  values.map((value) => isObject(value) ? sanitizeObject(value, audience, preserveNulls) : Array.isArray(value) ? sanitizeArray(value, audience, preserveNulls) : value);

const sanitizeObject = (
  obj: Record<string, JsonValue>,
  audience?: string,
  preserveNulls = false,
): Record<string, JsonValue> => {
  const result: Record<string, JsonValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (isInternalField(k, audience) || ["__proto__", "constructor", "prototype"].includes(k)) continue;
    if (v === null || v === undefined) {
      if (v === null && preserveNulls) result[k] = null;
      continue;
    }
    if (isObject(v)) {
      const nested = sanitizeObject(v as Record<string, JsonValue>, audience, preserveNulls);
      if (Object.keys(nested).length > 0) result[k] = nested;
    } else if (Array.isArray(v)) {
      result[k] = sanitizeArray(v, audience, preserveNulls);
    } else {
      result[k] = v;
    }
  }
  return result;
};

/**
 * Keys the widget layer owns and must never be schema-filtered away: the
 * checkout call-to-action (`url`/`link`) and the pre-computed $-prefixed UI
 * markers injected before normalization. Generic for every company.
 */
const isReservedWidgetKey = (key: string): boolean =>
  key.startsWith("$") || key === "url" || key === "link";

/**
 * Booking / availability signal fields the widget's calendar reads to block or
 * open dates — booked, blocked, unavailable, reserved, conflicting, or
 * available date ranges / slots (e.g. `conflictingBookings`, `bookedDates`,
 * `availableDates`). Preserved through schema filtering — like the reserved
 * checkout keys above — because the registration-time sample frequently has no
 * active bookings, so these fields are missing from the analyzer schema yet
 * appear at runtime. Matched by NAME SHAPE only, using the same tokens the
 * widget's calendar looks for; never an entity/company/industry name.
 */
const isAvailabilitySignalKey = (key: string): boolean =>
  /(unavailable|available|booked|blocked|disabled|reserved|conflicting|occupied)/i.test(
    key,
  );

const inferItemLabel = (entity: string): string => {
  const normalized = entity
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, " ");
  if (normalized.endsWith("ies")) return `${normalized.slice(0, -3)}y`;
  if (
    normalized.endsWith("ses") ||
    normalized.endsWith("xes") ||
    normalized.endsWith("ches") ||
    normalized.endsWith("shes")
  ) {
    return normalized.slice(0, -2);
  }
  if (normalized.endsWith("s")) return normalized.slice(0, -1);
  return normalized || "item";
};

const buildCapabilities = (
  params: any[] = [],
  method = "GET",
): CapabilitiesResult => {
  const capabilities: CapabilitiesResult = {};
  const upperMethod = String(method || "GET").toUpperCase();

  if (upperMethod === "POST" || upperMethod === "PUT")
    capabilities.create = true;
  if (upperMethod === "PUT" || upperMethod === "PATCH")
    capabilities.update = true;
  if (upperMethod === "DELETE") capabilities.delete = true;

  const dynamicKeys = params
    .filter((param) => param?.isDynamic)
    .map((param) =>
      String(param.inputName || param.key || "")
        .replace(/^\{|\}$/g, "")
        .trim()
        .toLowerCase(),
    )
    .filter(Boolean);

  const hasAny = (...names: string[]) =>
    names.some((name) => dynamicKeys.includes(name.toLowerCase()));

  if (hasAny("query", "q", "search", "keyword", "searchterm"))
    capabilities.search = true;
  if (hasAny("sort", "sortby", "orderby", "order", "direction"))
    capabilities.sort = true;
  if (
    hasAny(
      "filter",
      "filters",
      "status",
      "category",
      "type",
      "minprice",
      "maxprice",
      "fromdate",
      "todate",
      "startdate",
      "enddate",
    )
  ) {
    capabilities.filter = true;
  }
  if (hasAny("page", "offset", "limit", "pagesize", "perpage", "skip"))
    capabilities.pagination = true;

  return capabilities;
};

const hasCapabilities = (capabilities: CapabilitiesResult): boolean => {
  return Object.keys(capabilities).length > 0;
};

const extractPagination = (data: JsonValue): PaginationResult | undefined => {
  if (Array.isArray(data) || !isObject(data)) return undefined;
  if (["id", "_id", "key"].some((key) => Object.hasOwn(data, key)) && inferSemanticKind(data)) return undefined;
  let nextCursor: string | undefined;
  const next = isObject(data._links) ? data._links.next : undefined;
  if (typeof next === "string" && next.length <= 8000) {
    try {
      const url = new URL(next, "https://pagination.invalid");
      const cursor = url.searchParams.get("cursor");
      if (cursor && cursor.length <= 4000 && !url.username && !url.password) nextCursor = cursor;
    } catch {}
  }

  let page: number | undefined;
  let totalPages: number | undefined;
  let totalItems: number | undefined;
  let pageSize: number | undefined;

  for (const [key, value] of Object.entries(data)) {
    if (typeof value !== "number") continue;
    const normalizedKey = key.toLowerCase().replace(/[-_\s]/g, "");

    if (["page", "currentpage", "current"].includes(normalizedKey))
      page = value;
    if (["totalpages", "pages"].includes(normalizedKey)) totalPages = value;
    if (
      [
        "total",
        "totalcount",
        "totalitems",
        "totalrecords",
        "recordcount",
      ].includes(normalizedKey)
    )
      totalItems = value;
    if (["limit", "pagesize", "perpage", "per_page"].includes(normalizedKey))
      pageSize = value;
  }

  if (
    page === undefined &&
    totalPages === undefined &&
    totalItems === undefined &&
    pageSize === undefined &&
    nextCursor === undefined
  ) {
    for (const value of Object.values(data)) {
      if (!isObject(value)) continue;
      const nested = extractPagination(value);
      if (nested) return nested;
    }
  }

  if (
    page === undefined &&
    totalPages === undefined &&
    totalItems === undefined &&
    pageSize === undefined &&
    nextCursor === undefined
  )
    return undefined;

  const result: PaginationResult = {};
  if (page !== undefined) result.page = page;
  if (totalPages !== undefined) result.totalPages = totalPages;
  if (totalItems !== undefined) result.total = totalItems;
  if (pageSize !== undefined) result.limit = pageSize;
  if (nextCursor !== undefined) { result.nextCursor = nextCursor; result.hasNext = true; }

  return result;
};

const inferEntityName = (
  apiName: string,
  data: JsonValue,
): string | undefined => {
  if (Array.isArray(data)) {
    const cleaned = apiName
      .replace(/^(get|fetch|list|find|search|retrieve|load)\s+/i, "")
      .trim();
    return cleaned ? pluralize(cleaned) : "items";
  }

  if (isObject(data)) {
    const collection = findRecordCollection(data);
    if (collection?.key) return collection.key;
  }

  const cleaned = apiName
    .replace(/^(get|fetch|list|find|search|retrieve|load)\s+/i, "")
    .trim();
  return cleaned || undefined;
};

const pluralize = (value: string): string => {
  const normalized = value.trim().toLowerCase().replace(/\s+/g, "_");
  if (
    normalized.endsWith("s") ||
    normalized.endsWith("x") ||
    normalized.endsWith("ch") ||
    normalized.endsWith("sh")
  ) {
    return normalized;
  }
  return `${normalized}s`;
};

const isObject = (value: JsonValue): value is { [key: string]: JsonValue } => {
  return typeof value === "object" && value !== null && !Array.isArray(value);
};
