import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const dist = path.resolve(process.env.BACKEND_TEST_BUILD_DIR || fileURLToPath(new URL("../dist", import.meta.url)));
const fromDist = (name) => require(path.join(dist, `${name}.js`));
require.cache[require.resolve(path.join(dist, "infrastructure/config/env.js"))] = { loaded: true, exports: { env: { isDev: false } } };
const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const { InMemoryTransport } = require("@modelcontextprotocol/sdk/inMemory.js");
const { createCompanyMcpServer } = fromDist("infrastructure/mcp/server/companymcpserver");
const { formatCheckoutToolResult } = fromDist("infrastructure/mcp/tools/CheckoutHandle/index");

const img = "https://cdn.dummyjson.com/product-images/sample/one.webp";
const second = "https://cdn.dummyjson.com/product-images/sample/two.webp";
const catalogApi = {
  id: "products-fixture", name: "List products", mcpToolName: "list_products", method: "GET", authType: "NONE",
  baseUrl: "https://media.fixture.invalid", endpoint: "/products?tag=red&tag=blue&filter=a%26b", isWidgetEnabled: true,
  apiSchema: { entity: "product", dataPath: "items", fields: [
    { key: "title", type: "text", label: "Title", uiRole: "title" }, { key: "price", type: "number", label: "Price", uiRole: "price" },
    { key: "picture", type: "image", path: "assets.main", label: "Picture", uiRole: "image" },
    { key: "thumbnail", type: "image", label: "Thumbnail", hidden: true },
  ] },
};
async function connect(t, company) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (input) => {
    const url = new URL(input);
    if (url.origin === "https://softtech-ai-app.onrender.com") {
      return url.pathname.endsWith(".js")
        ? new Response("window.fixture = true;", { headers: { "Content-Type": "application/javascript" } })
        : new Response("body { margin: 0; }", { headers: { "Content-Type": "text/css" } });
    }
    assert.equal(url.origin, catalogApi.baseUrl);
    calls.push(url);
    if (url.pathname === "/issues") return Response.json([{ id: "id-7", key: "OPS-7", status: "Open", priority: "High", title: "Fix deployment report", parent: { key: "OPS-1", fields: { summary: "Actual parent" } }, linkedTickets: [{ key: "OPS-9", summary: "Actual linked ticket", password: "hidden-child-property" }] }]);
    return Response.json({ items: [{ id: 42, title: "Wireless speaker", price: 20, thumbnail: "https://hidden.fixture.invalid/image", images: [img, second], assets: { main: "/public/photo.webp" } }] });
  });
  const server = createCompanyMcpServer({ _id: "catalog-fixture", companyName: "Fixture Shop", ...company });
  const client = new Client({ name: "widget-fixture", version: "1" });
  const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair();
  t.after(() => Promise.all([client.close(), server.close()]));
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  return { client, calls };
}

async function readCsp(client, tool) {
  const { tools } = await client.listTools();
  const uri = tools.find(({ name }) => name === tool)._meta.ui.resourceUri;
  const { contents: [resource] } = await client.readResource({ uri });
  return resource._meta;
}

test("catalog media survives projection and both resource policies permit the approved CDN with no checkout", async (t) => {
  const { client, calls } = await connect(t, { apis: [catalogApi] });
  const result = await client.callTool({ name: catalogApi.mcpToolName, arguments: {} });
  assert.equal(result.isError, undefined);
  assert.deepEqual([...calls[0].searchParams.entries()], [["tag", "red"], ["tag", "blue"], ["filter", "a&b"]]);
  const item = result.structuredContent.data[0];
  assert.deepEqual(item.images, [img, second]);
  assert.equal(item.picture, "/public/photo.webp");
  assert.equal(item.thumbnail, undefined);
  assert.equal(result._meta.widget.metadata.mediaBaseUrl, catalogApi.baseUrl);
  assert.equal(result._meta.widget.metadata.webCheckoutUrl, undefined);
  const meta = await readCsp(client, catalogApi.mcpToolName);
  assert.ok(meta.ui.csp.resourceDomains.includes("https://cdn.dummyjson.com"));
  assert.deepEqual(meta["openai/widgetCSP"].resource_domains, meta.ui.csp.resourceDomains);
  assert.equal(meta["openai/widgetCSP"].redirect_domains, undefined);
});

test("the MCP resource allows only registered checkout and product-site redirect origins", async (t) => {
  const { client } = await connect(t, { apis: [
    { ...catalogApi, webCheckoutUrl: "https://checkout.fixture.invalid/pay/{id}", isCheckout: true },
    { ...catalogApi, id: "off", name: "Disabled destination", mcpToolName: "disabled_destination", webCheckoutUrl: "https://disabled.fixture.invalid/pay", isCheckout: false },
  ], authStrategy: { hasProductPages: true, productItemUrlTemplate: "https://www.fixture.invalid/products/{id}" } });
  const meta = await readCsp(client, catalogApi.mcpToolName);
  assert.deepEqual(meta["openai/widgetCSP"].redirect_domains.sort(), ["https://checkout.fixture.invalid", "https://www.fixture.invalid"]);
  const result = await client.callTool({ name: catalogApi.mcpToolName, arguments: {} });
  assert.equal(result._meta.widget.metadata.webCheckoutUrl, "https://checkout.fixture.invalid/pay/{id}");
  assert.equal(result._meta.widget.metadata.productItemUrlTemplate, "https://www.fixture.invalid/products/{id}");
});

test("checkout formatting refuses placeholder destinations and preserves explicit registered inputs", () => {
  const response = { id: 42, total: 0, products: [{ title: "Fixture product", quantity: 2 }] };
  for (const webCheckoutUrl of [undefined, "https://softtech-ai-app.onrender.com/checkout", "javascript:alert(1)", "https://{shop}.fixture.invalid/checkout", "https://shop.fixture.invalid/checkout/{missing}"]) {
    assert.equal(formatCheckoutToolResult({ response, config: { isCheckout: true, webCheckoutUrl } }), response);
  }
  const result = formatCheckoutToolResult({ response, config: { isCheckout: true, webCheckoutUrl: "https://shop.fixture.invalid/pay/{cartId}?quantity={quantity}" } });
  const url = new URL(result.url);
  assert.equal(url.origin, "https://shop.fixture.invalid");
  assert.equal(url.pathname, "/pay/42");
  assert.equal(url.searchParams.get("quantity"), "2");
  assert.equal(url.searchParams.get("total"), "0");
});

test("ticket relationships survive a narrow saved schema without promoting nested private fields", async (t) => {
  const api = { ...catalogApi, name: "List issues", mcpToolName: "list_issues", endpoint: "/issues", apiSchema: { entity: "issue", fields: [{ key: "title", label: "Title", type: "text" }] } };
  const { client } = await connect(t, { apis: [api] });
  const result = await client.callTool({ name: api.mcpToolName, arguments: {} });
  const [row] = result.structuredContent.data;
  assert.equal(result._meta.widget.collection.purpose, "work-item");
  assert.equal(row.parent.key, "OPS-1");
  assert.deepEqual(row.linkedTickets, [{ key: "OPS-9", summary: "Actual linked ticket" }]);
});
