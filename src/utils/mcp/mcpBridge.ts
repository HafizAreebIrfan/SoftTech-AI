import {
  receiveWidgetToolResult,
} from "../../infrastructure/store/mcpWidgetStore";

export {
  callMcpTool,
  sendFollowUpMessage,
  requestDisplayMode,
  getToolInput,
  openExternalUrl,
} from "./mcpAppBridge";
export type { WidgetDisplayMode } from "./mcpAppBridge";

/**
 * Re-render the widget with a freshly fetched tool result from an MCP tool call.
 */
export function applyReQueryResult(result: unknown): boolean {
  if (!result) return false;
  try {
    return receiveWidgetToolResult(result);
  } catch (err) {
    console.warn("[MCP Bridge] applyReQueryResult error:", err);
  }
  return false;
}

/**
 * Override the target of the ChatGPT fullscreen header "Open in {app}" button
 * (Apps SDK `setOpenInAppUrl`). Feature-detected no-op on hosts that lack it.
 * The href is a company-registered catalog URL passed by the caller.
 */
export function setOpenInApp(href: string): void {
  if (!href || typeof href !== "string") return;
  const safeHref = href.trim();
  if (!safeHref.startsWith("http://") && !safeHref.startsWith("https://")) {
    return;
  }

  const applyUrl = () => {
    const openai =
      typeof window !== "undefined"
        ? (window as any).openai ||
          (window.parent as any)?.openai ||
          (window.top as any)?.openai
        : undefined;

    if (typeof window !== "undefined") {
      (window as any).__OPEN_IN_APP_URL__ = safeHref;
    }

    try {
      if (typeof openai?.setOpenInAppUrl === "function") {
        try {
          openai.setOpenInAppUrl({ href: safeHref });
        } catch {
          openai.setOpenInAppUrl(safeHref);
        }
      }
      // Broadcast to parent frame across all standard host message conventions
      if (typeof window !== "undefined" && window.parent && window.parent !== window) {
        window.parent.postMessage(
          { jsonrpc: "2.0", method: "ui/setOpenInAppUrl", params: { href: safeHref } },
          "*",
        );
        window.parent.postMessage(
          { jsonrpc: "2.0", method: "setOpenInAppUrl", params: { href: safeHref } },
          "*",
        );
        window.parent.postMessage(
          { type: "setOpenInAppUrl", href: safeHref },
          "*",
        );
        window.parent.postMessage(
          { action: "setOpenInAppUrl", url: safeHref },
          "*",
        );
      }
    } catch (err) {
      console.warn("[MCP Bridge] setOpenInAppUrl failed:", err);
    }
  };

  // Run immediately
  applyUrl();

  // Retry in case window.openai is injected asynchronously by ChatGPT/host
  if (typeof window !== "undefined") {
    setTimeout(applyUrl, 300);
    setTimeout(applyUrl, 1000);
  }
}

/**
 * Pure string templating for registered redirect URLs. Replaces every `{key}`
 * token with `extra[key]` (e.g. a user-selected option) or `record[key]` —
 * matched context-aware and case-insensitively.
 * Ensures location IDs, car/product IDs, dates, and insurance tiers never clash.
 */
export function interpolateTemplate(
  template: string,
  record: Record<string, unknown> = {},
  extra: Record<string, unknown> = {},
  options: { preserveUnresolved?: boolean } = {},
): string {
  if (!template) return "";

  return template.replace(/\{([^}]+)\}/g, (_match, rawKey, offset, fullString) => {
    const unresolved = options.preserveUnresolved ? _match : "";
    const encode = (value: unknown) => {
      if (options.preserveUnresolved && (
        (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") ||
        (typeof value === "string" && !value.trim()) ||
        (typeof value === "number" && !Number.isFinite(value))
      )) return unresolved;
      try {
        return encodeURIComponent(String(value));
      } catch {
        return unresolved;
      }
    };
    let key = String(rawKey).trim();
    let lower = key.toLowerCase();

    // Check query parameter context preceding this placeholder (e.g. "pickupLocationId={id}")
    const preceding = fullString.slice(0, offset);
    const paramMatch = preceding.match(/([a-zA-Z0-9_-]+)=$/);
    const paramName = paramMatch ? paramMatch[1].toLowerCase() : "";

    // Contextual parameter inference: if key is generic "id", use the query param name
    if (lower === "id" || lower === "itemid" || lower === "val") {
      if (
        paramName.includes("pickup") ||
        (paramName.includes("location") && !paramName.includes("dropoff"))
      ) {
        key = "pickupLocationId";
        lower = "pickuplocationid";
      } else if (paramName.includes("dropoff") || paramName.includes("return")) {
        key = "dropoffLocationId";
        lower = "dropofflocationid";
      } else if (paramName.includes("car") || paramName.includes("vehicle")) {
        key = "carId";
        lower = "carid";
      } else if (paramName.includes("product") || paramName.includes("item")) {
        key = "productId";
        lower = "productid";
      }
    }

    // 1. Exact match in extra (user-selected options or explicit call params have highest priority)
    if (Object.hasOwn(extra, key) && extra[key] !== undefined && extra[key] !== null) {
      return encode(extra[key]);
    }
    for (const k of Object.keys(extra)) {
      if (k.toLowerCase() === lower && extra[k] !== undefined && extra[k] !== null) {
        return encode(extra[k]);
      }
    }

    // 2. Exact match in record (scalars only, not objects)
    if (
      Object.hasOwn(record, key) &&
      record[key] !== undefined &&
      record[key] !== null &&
      typeof record[key] !== "object"
    ) {
      return encode(record[key]);
    }
    for (const k of Object.keys(record)) {
      if (
        k.toLowerCase() === lower &&
        record[k] !== undefined &&
        record[k] !== null &&
        typeof record[k] !== "object"
      ) {
        return encode(record[k]);
      }
    }

    // 3. Semantic Fallbacks (Specific checks FIRST so they are never shadowed)

    // A. Locations (pickupLocationId, dropoffLocationId, locationId)
    if (
      lower.includes("location") ||
      lower.includes("pickup") ||
      lower.includes("dropoff") ||
      lower.includes("branch")
    ) {
      const locObj = (record.location || extra.location) as any;
      if (lower.includes("dropoff")) {
        const dVal =
          extra.dropoffLocationId ??
          extra.dropoffLocation ??
          extra.dropoffId ??
          extra.pickupLocationId ??
          extra.locationId ??
          record.dropoffLocationId ??
          record.locationId ??
          locObj?.id ??
          locObj?._id;
        if (dVal !== undefined && dVal !== null) return encode(dVal);
      }
      const lVal =
        extra.pickupLocationId ??
        extra.locationId ??
        extra.pickupLocation ??
        extra.location ??
        record.pickupLocationId ??
        record.locationId ??
        locObj?.id ??
        locObj?._id;
      if (lVal !== undefined && lVal !== null) return encode(lVal);
    }

    // B. Dates (pickupDate, dropoffDate, startDate, endDate, date, dateto)
    if (
      lower.includes("pickup") ||
      lower.includes("start") ||
      lower === "date" ||
      lower === "datefrom"
    ) {
      const dVal =
        extra.pickupDate ??
        extra.startDate ??
        extra.date ??
        extra.datefrom ??
        record.pickupDate ??
        record.startDate ??
        record.date ??
        new Date().toISOString().split("T")[0];
      if (dVal !== undefined && dVal !== null) return encode(dVal);
    }

    if (
      lower.includes("dropoff") ||
      lower.includes("end") ||
      lower === "dateto"
    ) {
      const dVal =
        extra.dropoffDate ??
        extra.endDate ??
        extra.dateto ??
        record.dropoffDate ??
        record.endDate ??
        record.dateto;
      if (dVal !== undefined && dVal !== null && dVal !== "") return encode(dVal);
    }

    // C. Tier / Insurance
    if (lower.includes("insurance") || lower === "tier") {
      const tVal =
        extra.insuranceTier ??
        extra.insurancetier ??
        extra.tier ??
        record.insuranceTier ??
        record.insurancetier ??
        record.tier;
      if (tVal !== undefined && tVal !== null) return encode(tVal);
    }

    // D. Quantity
    if (lower === "qty" || lower === "quantity" || lower === "count") {
      const qVal = extra.quantity ?? extra.qty ?? record.quantity ?? record.qty ?? 1;
      return encode(qVal);
    }

    // E. Price / Total
    if (
      lower === "price" ||
      lower === "total" ||
      lower === "amount" ||
      lower.includes("rate")
    ) {
      const pVal =
        extra.total ??
        extra.price ??
        record.$price ??
        record.price ??
        record.pricePerDay ??
        record.dailyRate ??
        record.amount;
      if (pVal !== undefined && pVal !== null) return encode(pVal);
    }

    // F. Entity / Car / Product ID (Strict check so it doesn't match location keys)
    if (
      lower === "id" ||
      lower === "carid" ||
      lower === "productid" ||
      lower === "itemid" ||
      lower === "_id"
    ) {
      const idVal = record.id ?? record._id ?? extra.carId ?? extra.productId ?? extra.id ?? extra._id;
      if (idVal !== undefined && idVal !== null) return encode(idVal);
    }

    return unresolved;
  });
}
