import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { build } from "esbuild";
import { JSDOM } from "jsdom";
import { act, createElement } from "react";

const dom = new JSDOM('<div id="root"></div>', { url: "https://widget.fixture.invalid/" });
const { window } = dom;
Object.assign(globalThis, { window, document: window.document, localStorage: window.localStorage, HTMLElement: window.HTMLElement, IS_REACT_ACT_ENVIRONMENT: true });
const { createRoot } = await import("react-dom/client");
test.after(() => window.close());

const { outputFiles } = await build({
  stdin: { contents: `
    export { GenericWidgetRenderer } from "./src/presentation/widgets/GenericWidget";
    export { useMcpWidgetStore } from "./src/infrastructure/store/mcpWidgetStore";
    export { useCartStore } from "./src/infrastructure/store/cartStore";
    export { renderImage } from "./src/presentation/widgets/helper/RenderImage";
    export { extractRecordImages } from "./src/presentation/widgets/helper/RenderImage/getproxiedimageurl";
    export { resolveCartCheckoutUrl } from "./src/utils/checkout/widgetCommerce";
    export { readWorkItemRelationships } from "./src/domain/widgets/workItemRelationships";
    export { projectSemanticRecord } from "./src/domain/widgets/recordSemantics";
  `, resolveDir: fileURLToPath(new URL("../", import.meta.url)) },
  bundle: true, platform: "node", format: "cjs", packages: "external", write: false,
  define: { "import.meta.env.DEV": "false" },
  plugins: [{ name: "offline-widget", setup(builder) {
    builder.onResolve({ filter: /\.module\.css$/ }, () => ({ path: "styles", namespace: "test" }));
    builder.onResolve({ filter: /^@modelcontextprotocol\/ext-apps\/react$/ }, () => ({ path: "host", namespace: "test" }));
    builder.onResolve({ filter: /^\.\.\/\.\.\/\.\.\/hooks$/ }, ({ resolveDir }) => builder.resolve("../../../hooks/usetheme", { resolveDir, kind: "import-statement" }));
    builder.onResolve({ filter: /\/MapBlock\/MapBlock$/ }, () => ({ path: "map", namespace: "test" }));
    builder.onLoad({ filter: /^styles$/, namespace: "test" }, () => ({ contents: "export default new Proxy({}, { get: (_, key) => String(key) });" }));
    builder.onLoad({ filter: /^host$/, namespace: "test" }, () => ({ contents: "export const useApp = () => ({ app: null, isConnected: false });" }));
    builder.onLoad({ filter: /^map$/, namespace: "test" }, () => ({ contents: "export const MapBlock = () => null;" }));
  } }],
});
const module = { exports: {} };
new Function("require", "module", "exports", outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const { GenericWidgetRenderer, useMcpWidgetStore, useCartStore, renderImage, extractRecordImages, resolveCartCheckoutUrl, readWorkItemRelationships, projectSemanticRecord } = module.exports;

const container = document.getElementById("root");
const text = () => container.textContent;
const button = (label) => [...container.querySelectorAll("button")].find((el) => el.textContent.trim() === label);
const payload = (data, collection, metadata = {}, other = {}) => ({ structuredContent: { title: "Fixture", data, collection, audience: "customer", metadata, ...other } });
async function mount(t, initial) {
  const root = createRoot(container);
  t.after(async () => {
    await act(() => root.unmount());
    useMcpWidgetStore.setState({ toolResult: null, subViewHistory: [] });
    useCartStore.getState().clearCart();
    delete window.openai;
  });
  const update = (toolResult) => act(() => useMcpWidgetStore.setState({ toolResult, subViewHistory: [] }));
  await update(initial);
  await act(() => root.render(createElement(GenericWidgetRenderer)));
  return update;
}

const product = { id: 42, title: "Fixture wireless speaker", price: 25, url: "https://not-checkout.fixture.invalid/payment" };
const productCollection = { entity: "products", layout: "general", purpose: "product" };
const checkout = "https://checkout.fixture.invalid/confirm?item={id}&count={quantity}";
const website = "https://shop.fixture.invalid/catalog/products/{id}";

test("product details hide purchase and cart without a real configured checkout", async (t) => {
  const update = await mount(t, payload([product], productCollection, { companyName: "Example Shop", webCheckoutUrl: "https://softtech-ai-app.onrender.com/checkout" }, { actions: [{ id: "create_order", tool: "create_order" }] }));
  assert.match(text(), /Fixture wireless speaker/);
  assert.doesNotMatch(text(), /Buy now|Add to cart|Proceed to Checkout|Shopping Cart/);
  assert.equal(container.querySelector('a[href*="not-checkout"]'), null);
  await act(() => useCartStore.getState().setViewFullCart(true));
  assert.doesNotMatch(text(), /Shopping Cart/);
  await update(payload([product], productCollection, { companyName: "Example Shop", isCheckout: false, webCheckoutUrl: checkout }));
  assert.equal(button("Buy now"), undefined);
});

test("configured checkout and item website remain separate and use their exact destinations", async (t) => {
  const visited = [];
  window.openai = { openExternal({ href }) { visited.push(href); } };
  await mount(t, payload([product], productCollection, { companyName: "Example Shop", hasGlobalCheckout: true, globalCheckoutUrl: checkout, hasProductPages: true, productItemUrlTemplate: website }));
  assert.ok(button("Add to cart"));
  const buy = button("Buy now");
  assert.ok(buy);
  const site = [...container.querySelectorAll("a")].find((el) => el.textContent.trim() === "View on Example Shop website");
  assert.equal(site?.href, "https://shop.fixture.invalid/catalog/products/42");
  await act(() => buy.click());
  await act(() => site.click());
  assert.deepEqual(visited, ["https://checkout.fixture.invalid/confirm?item=42&count=1", "https://shop.fixture.invalid/catalog/products/42"]);
  assert.equal(resolveCartCheckoutUrl({ globalCheckoutUrl: checkout }, [{ id: 42, price: 25, quantity: 1 }, { id: 7, price: 1, quantity: 1 }], 26), undefined);
});

test("media uses declared fields, safe origin resolution and a single direct fallback", async (t) => {
  const first = "https://cdn.dummyjson.com/product-images/sample/1.webp";
  const second = "https://cdn.dummyjson.com/product-images/sample/2.webp";
  assert.deepEqual(extractRecordImages({ url: "https://shop.fixture.invalid/item", images: `${first}, ${second}` }), [first, second]);
  assert.deepEqual(extractRecordImages({ images: [{ url: "javascript:alert(1)" }], url: first }), []);
  assert.deepEqual(extractRecordImages({ gallery: [{ src: "/photos/p1.webp" }] }, [], "https://api.fixture.invalid/v1"), ["https://api.fixture.invalid/photos/p1.webp"]);
  assert.deepEqual(extractRecordImages({ image: first }, [{ key: "image", hidden: true, type: "image" }]), []);
  const root = createRoot(container);
  t.after(async () => { await act(() => root.unmount()); });
  await act(() => root.render(renderImage(first, "Fixture photo", "cover")));
  const initial = container.querySelector("img");
  assert.equal(initial.crossOrigin, "anonymous");
  await act(() => initial.dispatchEvent(new window.Event("error")));
  const retry = container.querySelector("img");
  assert.notEqual(initial, retry);
  assert.equal(retry.getAttribute("crossorigin"), null);
  assert.equal(retry.src, first);
  await act(() => retry.dispatchEvent(new window.Event("error")));
  assert.equal(container.querySelector("img"), null);
  assert.match(container.querySelector('[role="img"]').getAttribute("aria-label"), /unavailable/i);
  await act(() => root.render(renderImage(second, "Another photo", "cover")));
  assert.equal(container.querySelector("img").src, second);
  assert.equal(container.querySelector("img").crossOrigin, "anonymous");
});

const ticket = { id: "local-7", key: "OPS-7", fields: {
  summary: "Repair the deployment report", priority: { name: "High" }, dueDate: "2026-11-29", assignee: { name: "Fixture User" },
  parent: { key: "OPS-1", fields: { summary: "Improve deployment checks", status: { name: "Not the current status" } } },
  issuelinks: [
    { outwardIssue: { key: "OPS-8", fields: { summary: "Restore the index", status: { name: "In progress" } } } },
    { inwardIssue: { key: "OPS-9", url: "javascript:alert(1)", fields: { summary: "Recover the summary", status: { name: "In progress" } } } },
    { outwardIssue: { key: "OPS-8" } }, { inwardIssue: { key: "OPS-7" } },
  ],
} };

test("ticket relationships show actual parent, linked records and status counts only in Record view", async (t) => {
  const { parent, linked } = readWorkItemRelationships(ticket, [], ticket.key);
  assert.equal(parent.identifier, "OPS-1");
  assert.deepEqual(linked.map(({ identifier }) => identifier), ["OPS-8", "OPS-9"]);
  assert.equal(linked[1].href, null);
  assert.equal(readWorkItemRelationships(ticket, [{ key: "parent", path: "fields.parent", hidden: true }], ticket.key).parent, undefined);
  assert.equal(projectSemanticRecord(ticket, [], "work-item").status, null, "a parent status is not the ticket status");
  await mount(t, payload([ticket], { layout: "table", purpose: "work-item" }));
  assert.match(text(), /Parent work item.*OPS-1.*Improve deployment checks/);
  assert.match(text(), /Linked work items.*Restore the index.*Recover the summary/);
  assert.match(text(), /Linked item statuses.*In progress2/);
  assert.doesNotMatch(text(), /Table view|Not the current status/);
  assert.equal(container.querySelector("table"), null);
});

test("the AQI renderer shows returned values rather than inventing Good", async (t) => {
  const collection = { purpose: "air-quality", layout: "general" };
  const update = await mount(t, payload({ coord: { lat: 0, lon: 0 }, list: [{ main: { aqi: 4 }, components: { pm2_5: 61.96, no: 0, notAPollutant: 72 } }] }, collection));
  assert.match(text(), /4AQI.*Poor/);
  assert.match(text(), /PM₂.₅61.96μg\/m³.*Nitric oxide \(NO\)0μg\/m³/);
  assert.doesNotMatch(text(), /notAPollutant/);
  await update(payload({ list: [{ main: { aqi: 0 }, components: { no: 0 } }] }, collection));
  assert.match(text(), /index was not reported/);
  assert.doesNotMatch(text(), /Good|1AQI/);
  await update(payload({ list: [] }, collection));
  assert.match(text(), /No air quality measurements were returned/);
  await update(payload({ coord: { lat: 0, lon: 0 }, list: [{ name: "A regular result" }] }, { layout: "table", fields: [{ key: "name", type: "text", label: "Name" }] }));
  assert.match(text(), /A regular result/);
  assert.doesNotMatch(text(), /AQI|air quality measurements/);
});
