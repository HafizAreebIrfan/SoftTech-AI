import type { FormatCheckoutOptions } from "../../../../domain/interface/checkoutinterface";

export function readCheckoutWebTemplate(value: unknown): string | undefined {
  if (typeof value !== "string") return;
  const template = value.trim();
  const authority = /^https?:\/\/([^/?#]+)/i.exec(template)?.[1];
  if (!authority || /[{}]/.test(authority) || /[\\\s\x00-\x1f\x7f]/.test(template)) return;
  try {
    const url = new URL(template.replace(/\{[^{}]+\}/g, "value"));
    const host = url.hostname.toLowerCase();
    if (url.username || url.password || /^[\d.]+$|[\[\]:]/.test(host) || !host.includes(".") || /\.(localhost|local|internal)\.?$/.test(host)) return;
    if (/^softtech-ai(?:-app)?\.onrender\.com\.?$/.test(host) && /^\/checkout(?:dummy)?(?:\/|$)/i.test(decodeURIComponent(url.pathname))) return;
    return template;
  } catch { return; }
}

export function registeredApiCheckoutUrl(api: { webCheckoutUrl?: string; isCheckout?: boolean; isCheckoutApi?: boolean }) {
  if ((api.isCheckout ?? api.isCheckoutApi) === false) return;
  return readCheckoutWebTemplate(api.webCheckoutUrl);
}

export function formatCheckoutToolResult({ response, config, platformType = "web" }: FormatCheckoutOptions) {
  if (!config.isCheckout || !response || typeof response !== "object" || Array.isArray(response) ||
      response.success === false || response.ok === false || response.error) return response;

  const web = readCheckoutWebTemplate(config.webCheckoutUrl);
  const mobile = typeof config.mobileDeepLinkUrl === "string" ? config.mobileDeepLinkUrl.trim() : "";
  const mobileUniversal = readCheckoutWebTemplate(mobile);
  const mobileCustom = /^[a-z][a-z0-9+.-]*:\/\/[^\s]+$/i.test(mobile) &&
    !/^(javascript|data|file|blob|http|https):/i.test(mobile) ? mobile : undefined;
  const mobileTarget = mobileUniversal ?? mobileCustom;
  const base = platformType === "mobile" && mobileTarget ? mobileTarget : web;
  if (!base) return response;

  const cartId = response.cartId ?? response.id;
  const primary = Array.isArray(response.products) ? response.products[0] : undefined;
  const total = response.discountedTotal ?? response.total;
  const title = primary?.title ?? response.title;
  const quantity = primary?.quantity ?? response.quantity;
  const values = { cartId, id: cartId, total, title, quantity, qty: quantity };
  const filled = base.replace(/\{([^{}]+)\}/g, (token, key: string) => {
    const value = values[key as keyof typeof values];
    return typeof value === "string" && value.trim() || typeof value === "number" && Number.isFinite(value)
      ? encodeURIComponent(String(value)) : token;
  });
  if (/[{}]/.test(filled)) return response;

  let finalUrl: string;
  try {
    const url = new URL(filled);
    if (url.username || url.password) return response;
    for (const [key, value] of Object.entries({ cartId, total, title, quantity })) {
      if (!url.searchParams.has(key) && (typeof value === "string" && value.trim() || typeof value === "number" && Number.isFinite(value))) {
        url.searchParams.set(key, String(value));
      }
    }
    finalUrl = url.href;
  } catch { return response; }

  return {
    ...response,
    $title: cartId == null ? "Review your order" : `Review cart #${cartId}`,
    ...(total !== undefined && { $price: total }),
    url: finalUrl,
    link: finalUrl,
    actions: [{ id: "proceed_checkout", label: "Continue to company checkout", type: "url", url: finalUrl }],
  };
}
