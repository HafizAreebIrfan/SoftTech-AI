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
window.HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
window.HTMLDialogElement.prototype.close ??= function () { this.open = false; };
const { createRoot } = await import("react-dom/client");
test.after(() => window.close());

const { outputFiles } = await build({
  stdin: { contents: `
    export { ApiEditor } from "./src/presentation/components/api/ApiEditor";
    export * from "./src/domain/company/apiEditorEndpoint";
    export { saveCompanyApiDisplay } from "./src/adapters/api/companyManagementApi";
  `, resolveDir: fileURLToPath(new URL("../", import.meta.url)) },
  bundle: true, platform: "node", format: "cjs", packages: "external", write: false,
  define: { "import.meta.env.DEV": "false" },
  plugins: [{ name: "test-css", setup(builder) {
    builder.onResolve({ filter: /\.module\.css$/ }, () => ({ path: "styles", namespace: "test" }));
    builder.onLoad({ filter: /^styles$/, namespace: "test" }, () => ({ contents: "export default {};" }));
  } }],
});
const module = { exports: {} };
new Function("require", "module", "exports", outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
const { ApiEditor, prepareEditorEndpoint, draftEditorDescription, saveCompanyApiDisplay } = module.exports;

const endpoint = "https://api.fixture.invalid/v2/{ticketId}?max=10&filter=Open+now&tag=red&tag=blue";

test("endpoint import preserves edited values and extracts path/unique query fields without losing repeats", () => {
  const keep = { key: "max", value: "30", isDynamic: false, location: "query" };
  const imported = prepareEditorEndpoint(endpoint, [keep]);
  assert.equal(imported.baseUrl, "https://api.fixture.invalid");
  assert.equal(imported.endpoint, "/v2/{ticketId}?tag=red&tag=blue");
  assert.equal(imported.rows[0], keep);
  assert.deepEqual(imported.rows.slice(1), [
    { key: "ticketId", type: "string", isDynamic: true, required: true, location: "path" },
    { key: "filter", value: "Open now", type: "string", isDynamic: true, location: "query" },
  ]);
  assert.equal(prepareEditorEndpoint(imported.href, imported.rows).added, 0);
  assert.equal(prepareEditorEndpoint("http://api.fixture.invalid/items/:id?count=0", []).rows[1].value, "0");
  assert.throws(() => prepareEditorEndpoint(endpoint, [{ key: "tag", value: "previous" }]), /repeats/);
  for (const url of ["javascript:alert(1)", "https://owner:private@api.fixture.invalid/x", "https://api.fixture.invalid/x?appid=private", "https://api.fixture.invalid/x?api_key=private", "https://api.fixture.invalid/x#fragment"]) {
    assert.throws(() => prepareEditorEndpoint(url, []));
  }
});

test("a new API saves an editable automatic description but never rewrites an authored one", async (t) => {
  const root = createRoot(document.getElementById("root"));
  t.after(async () => { await act(() => root.unmount()); });
  const saves = [];
  const props = { companyName: "Fixture Co", onClose() {}, onSave: (data) => saves.push(data), saving: false, error: "" };
  await act(() => root.render(createElement(ApiEditor, props)));
  const named = (label) => [...document.querySelectorAll("input,textarea")].find((el) => el.labels?.[0]?.querySelector("span")?.textContent === label);
  const button = (name) => [...document.querySelectorAll("button")].find((el) => el.textContent.trim() === name);
  const enter = async (label, value) => {
    const el = named(label);
    assert.ok(el, label);
    await act(() => {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value").set.call(el, value);
      el.dispatchEvent(new window.Event("input", { bubbles: true }));
    });
  };
  await enter("API name", "Find tickets");
  const paste = new window.Event("paste", { bubbles: true, cancelable: true });
  Object.defineProperty(paste, "clipboardData", { value: { getData: () => endpoint } });
  await act(() => named("Endpoint URL").dispatchEvent(paste));
  assert.equal(named("Endpoint URL").value, "https://api.fixture.invalid/v2/{ticketId}?tag=red&tag=blue");
  assert.match(document.querySelector('[role="status"]').textContent, /Added 3 parameters/);
  await act(() => button("Add API").click());
  assert.match(saves[0].mcpDescription, /Fixture Co/);
  assert.match(saves[0].mcpDescription, /ticketId/);
  assert.doesNotMatch(saves[0].mcpDescription, /Open now|tag=red/);
  assert.deepEqual(saves[0].params.map(({ key }) => key), ["ticketId", "max", "filter"]);
  assert.equal(saves[0].endpoint, "/v2/{ticketId}?tag=red&tag=blue");
  await act(() => button("Tool description").click());
  await enter("MCP tool description", "A reviewed description from the workspace owner.");
  await act(() => button("Add API").click());
  assert.equal(saves[1].mcpDescription, "A reviewed description from the workspace owner.");
  assert.doesNotMatch(draftEditorDescription({ name: "Weather", method: "GET", endpoint: "/air?appid=secret", params: [{ key: "appid", value: "secret" }, { key: "lat" }], body: [], companyName: "Fixture" }), /appid|secret/);
});

test("the display save adapter sends all edits with the saved revision in a single request", async (t) => {
  const company = { _id: "fixture-company", updatedAt: "2026-11-29T01:00:00.000Z" };
  const updates = [{ apiId: "read-a", isWidgetEnabled: false }, { apiId: "read-b", isMapViewEnabled: true }];
  const fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.match(String(url), /\/api\/companies\/fixture-company\/api-management$/);
    assert.deepEqual(JSON.parse(options.body), { action: "update-display", expectedUpdatedAt: company.updatedAt, updates });
    return Response.json({ success: true, data: { ...company, apis: [] } });
  });
  assert.equal((await saveCompanyApiDisplay(company, updates)).success, true);
  assert.equal(fetch.mock.callCount(), 1);
});
