import type { CollectionPurpose, WidgetAudience } from "../../domain/entities/GenericWidget";
import { interpolateTemplate } from "../mcp/mcpBridge";

type Metadata = Record<string, unknown>;
type RecordValues = Record<string, unknown>;
const TOKEN = /\{[^{}]+\}/g;
const UNSAFE_URL_CHAR = /[\s\\\u0000-\u001f\u007f]/;
const HTTP_AUTHORITY = /^https?:\/\/([^/?#]+)/i;
const PLACEHOLDER_HOSTS = new Set(["softtech-ai-app.onrender.com", "softtech-ai.onrender.com"]);

/** Only literal, absolute HTTP(S) destinations; no credentials or browser-local hosts. */
export function readCommerceUrl(value: unknown): URL | undefined {
  if (typeof value !== "string") return;
  const text = value.trim();
  if (!HTTP_AUTHORITY.test(text) || UNSAFE_URL_CHAR.test(text) || /[{}]|%7[bd]/i.test(text)) return;
  try {
    const url = new URL(text);
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (url.username || url.password || !host.includes(".") ||
        /(?:\.(?:localhost|local|internal)$)|^\d+(?:\.\d+)*$/.test(host) || host.includes(":")) return;
    // Never resurface the old SoftTech demo checkout, even from a stale result.
    if (PLACEHOLDER_HOSTS.has(host) && /^\/checkout(?:dummy)?(?:\/|$)/i.test(decodeURIComponent(url.pathname))) return;
    return url;
  } catch {
    return;
  }
}

const inspectTemplate = (value: unknown): string | undefined => {
  if (typeof value !== "string") return;
  const template = value.trim();
  const authority = HTTP_AUTHORITY.exec(template)?.[1];
  if (!authority || /[{}]/.test(authority)) return;
  return readCommerceUrl(template.replace(TOKEN, "value")) ? template : undefined;
};

const readAuth = (metadata: Metadata): Metadata => {
  const auth = metadata.authStrategy;
  return auth && typeof auth === "object" && !Array.isArray(auth) ? auth as Metadata : {};
};

function checkoutTemplates(metadata: Metadata): string[] {
  const auth = readAuth(metadata);
  const global = (auth.hasGlobalCheckout ?? metadata.hasGlobalCheckout) !== false
    ? inspectTemplate(auth.globalCheckoutUrl) ?? inspectTemplate(metadata.globalCheckoutUrl)
    : undefined;
  const api = (metadata.isCheckout ?? metadata.isCheckoutApi) !== false
    ? inspectTemplate(metadata.webCheckoutUrl)
    : undefined;
  const mobile = (metadata.isCheckout ?? metadata.isCheckoutApi) !== false
    ? inspectTemplate(metadata.mobileDeepLinkUrl ?? metadata.mobileDeepLink)
    : undefined;
  const isMobile = String(metadata.platformType || "").toLowerCase() === "mobile";
  const ordered = isMobile ? [mobile, api, global] : [global, api, mobile];
  return Array.from(new Set(ordered.filter((template): template is string => Boolean(template))));
}

export interface CheckoutActionTargets {
  webUrl?: string;
  mobileAppUrl?: string;
  preferredUrl?: string;
  isCustomSchemeOnly: boolean;
}

export function resolveCheckoutActionTargets(metadata: Metadata, record: RecordValues, values: RecordValues = {}): CheckoutActionTargets {
  const auth = readAuth(metadata);
  const webTemplate = ((metadata.isCheckout ?? metadata.isCheckoutApi) !== false ? inspectTemplate(metadata.webCheckoutUrl) : undefined)
    ?? ((auth.hasGlobalCheckout ?? metadata.hasGlobalCheckout) !== false ? inspectTemplate(auth.globalCheckoutUrl) ?? inspectTemplate(metadata.globalCheckoutUrl) : undefined);
  const rawMobile = (metadata.isCheckout ?? metadata.isCheckoutApi) !== false ? (metadata.mobileDeepLinkUrl ?? metadata.mobileDeepLink) : undefined;
  const mobileTemplate = inspectTemplate(rawMobile);
  const webUrl = webTemplate ? resolveTemplate(webTemplate, record, values) : undefined;
  const mobileAppUrl = mobileTemplate ? resolveTemplate(mobileTemplate, record, values) : undefined;
  const isMobile = String(metadata.platformType || "").toLowerCase() === "mobile";
  const isCustomSchemeOnly = Boolean(
    typeof rawMobile === "string" &&
    /^[a-z][a-z0-9+.-]*:\/\//i.test(rawMobile.trim()) &&
    !/^https?:\/\//i.test(rawMobile.trim()) &&
    !webUrl
  );
  return {
    webUrl,
    mobileAppUrl,
    preferredUrl: (isMobile ? mobileAppUrl ?? webUrl : webUrl ?? mobileAppUrl),
    isCustomSchemeOnly,
  };
}

function resolveTemplate(template: string, record: RecordValues, values: RecordValues): string | undefined {
  return readCommerceUrl(interpolateTemplate(template, record, values, { preserveUnresolved: true }))?.href;
}

export const hasConfiguredCheckout = (metadata: Metadata = {}) => checkoutTemplates(metadata).length > 0;

export const getWidgetCommerceMetadata = (): Metadata => {
  if (typeof window === "undefined") return {};
  const globals = window as Window & {
    __WIDGET_METADATA__?: Metadata;
    __WIDGET_DATA__?: { metadata?: Metadata };
  };
  return globals.__WIDGET_METADATA__ ?? globals.__WIDGET_DATA__?.metadata ?? {};
};

export const allowsWidgetCommerce = (purpose?: CollectionPurpose, audience?: WidgetAudience) =>
  audience !== "admin" && (purpose === undefined || purpose === "product" || purpose === "action");

export function resolveCheckoutUrl(metadata: Metadata, record: RecordValues, values: RecordValues = {}): string | undefined {
  for (const template of checkoutTemplates(metadata)) {
    const url = resolveTemplate(template, record, values);
    if (url) return url;
  }
}

export function getCatalogUrl(metadata: Metadata): string | undefined {
  const auth = readAuth(metadata);
  if ((auth.hasProductPages ?? metadata.hasProductPages) === false) return;
  return (readCommerceUrl(auth.shopCatalogUrl) ?? readCommerceUrl(metadata.shopCatalogUrl))?.href;
}

export function resolveProductSiteUrl(metadata: Metadata, record: RecordValues, values: RecordValues = {}, checkoutUrl?: string): string | undefined {
  const auth = readAuth(metadata);
  if ((auth.hasProductPages ?? metadata.hasProductPages) === false) return;
  const template = inspectTemplate(auth.productItemUrlTemplate) ?? inspectTemplate(metadata.productItemUrlTemplate) ?? inspectTemplate(metadata.itemUrlTemplate);
  const catalogUrl = getCatalogUrl(metadata);
  const isDifferentFromCheckout = (url?: string): url is string => Boolean(url && url !== checkoutUrl);
  if (template) {
    const url = resolveTemplate(template, record, values);
    if (isDifferentFromCheckout(url)) return url;
  }

  // Product data is not registration. Only explicit item-page fields may
  // supply a destination and only on an already registered website origin.
  const website = [metadata.websiteURL, metadata.websiteUrl, metadata.website].map(readCommerceUrl).find(Boolean);
  const websiteOrigins = [readCommerceUrl(catalogUrl)?.origin, website?.origin].filter(Boolean);
  for (const value of [record.productUrl, record.product_url, record.itemUrl, record.item_url, record.permalink]) {
    const item = readCommerceUrl(value);
    if (item && websiteOrigins.includes(item.origin) && isDifferentFromCheckout(item.href)) return item.href;
  }
  if (isDifferentFromCheckout(catalogUrl)) return catalogUrl;
  const homepage = website?.href;
  return isDifferentFromCheckout(homepage) ? homepage : undefined;
}

interface CartCheckoutLine {
  id: string | number;
  price: number | string;
  quantity: number;
  options?: Record<string, unknown>;
}

export function resolveCartCheckoutUrl(
  metadata: Metadata,
  lines: readonly CartCheckoutLine[],
  total: number,
  cartId?: string | number,
): string | undefined {
  if (lines.length === 0) return;
  const single = lines.length === 1 ? lines[0] : undefined;
  const quantity = lines.reduce((count, item) => count + item.quantity, 0);
  // Never apply the first item's ID to a multi-product cart. Only the saved
  // checkout template can express how the company handles a whole cart.
  return resolveCheckoutUrl(metadata, {}, {
    ...single?.options,
    ...(single ? { id: single.id, itemId: single.id, productId: single.id, price: single.price } : {}),
    cartId,
    quantity,
    qty: quantity,
    totalQuantity: quantity,
    total,
    amount: total,
  });
}
