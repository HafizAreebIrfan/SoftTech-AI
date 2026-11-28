import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const buildDir = path.resolve(process.env.BACKEND_TEST_BUILD_DIR || fileURLToPath(new URL("../dist", import.meta.url)));
const fromBuild = (name) => require(path.join(buildDir, `${name}.js`));
// Do not let the in-memory server load the repository's .env.
require.cache[require.resolve(path.join(buildDir, "infrastructure/config/env.js"))] = {
  loaded: true, exports: { env: { isDev: false } },
};
const { Client } = require("@modelcontextprotocol/sdk/client/index.js");
const { InMemoryTransport } = require("@modelcontextprotocol/sdk/inMemory.js");
const { createCompanyMcpServer } = fromBuild("infrastructure/mcp/server/companymcpserver");
const { mcpRequestContext } = fromBuild("adapters/http/controllers/mcp/mcptransportlayer");
const { withRequestUploadFiles } = fromBuild("infrastructure/mcp/tools/RegisterCompanyTools/multipartRequestFiles");

const companyId = "openweather-fixture";
const toolName = "call_check_air_quality";
const openWeatherOrigin = "https://api.openweathermap.org";
const openWeatherPath = "/data/2.5/air_pollution";
const appId = "mock-upstream-credential";
const karachi = { lat: 24.8607, long: 67.0011 };
const params = [
  { key: "lat", type: "number", isDynamic: true, value: "1", defaultValue: "2" },
  { key: "long", type: "number", isDynamic: true, value: "3", defaultValue: "4" },
  { key: "appid", isDynamic: false, value: appId },
  { key: "units", isDynamic: false, value: "metric" },
];
const api = {
  id: "saved-air-quality", name: "Locations air quality summary", mcpToolName: toolName,
  baseUrl: openWeatherOrigin, endpoint: openWeatherPath, method: "GET", authType: "NONE",
  params: [JSON.stringify(params)], isWidgetEnabled: true, isMapViewEnabled: true,
  apiSchema: {
    entity: "locations", dataPath: "list", defaultLayout: "catalog",
    fields: [
      { key: "lon", path: "coord.lon", type: "longitude" },
      { key: "lat", path: "coord.lat", type: "latitude" },
      { key: "aqi", path: "main.aqi", type: "number" },
    ],
  },
};
const snapshot = {
  coord: { lat: 24.86, lon: 67, appid: appId },
  list: [{ dt: 1795867200, main: { aqi: 4, hidden: "private" }, components: { co: 240.5, no: 0, pm2_5: 42.9, pm10: 55, other: 1 } }],
  appid: appId,
};

async function withClient(t, APIs, respond) {
  const upstream = [];
  t.mock.method(globalThis, "fetch", async (input, options) => {
    const url = new URL(input);
    upstream.push({ url, options });
    return respond(url, options);
  });
  const server = createCompanyMcpServer({ _id: companyId, companyName: "Public Data Fixture", apis: APIs });
  const client = new Client({ name: "air-quality-fixture", version: "1" });
  const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair();
  t.after(() => Promise.all([client.close(), server.close()]));
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  return { client, upstream };
}

function call(client, args, name = toolName) {
  return client.callTool({ name, arguments: args });
}

function assertOpenWeatherRequest(request, lat, lon) {
  assert.equal(request.url.origin, openWeatherOrigin);
  assert.equal(request.url.pathname, openWeatherPath);
  assert.deepEqual([...request.url.searchParams], [["lat", lat], ["lon", lon], ["appid", appId]]);
  assert.equal(request.options.method, "GET");
  assert.equal(request.options.redirect, "manual");
  assert.equal(new Headers(request.options.headers).get("authorization"), null);
}

test("the advertised long alias works end to end and the AQI envelope bypasses location/analytics inference", async (t) => {
  const { client, upstream } = await withClient(t, [api], () => Response.json(snapshot));
  const { tools: [tool] } = await client.listTools();
  assert.equal(tool.name, toolName);
  assert.ok(tool.inputSchema.properties.long);
  assert.equal(tool.inputSchema.properties.lon, undefined);
  assert.equal(tool.inputSchema.properties.appid, undefined);
  assert.match(tool.inputSchema.properties.long.description, /do not guess/i);
  assert.match(tool.description, /actual coordinates/i);

  const result = await mcpRequestContext.run({ authHeader: "Bearer fixture-not-for-openweather" }, () =>
    call(client, { ...karachi, user_raw_prompt: "Location statistics breakdown" }));
  assert.equal(result.isError, undefined);
  assert.equal(upstream.length, 1);
  assertOpenWeatherRequest(upstream[0], "24.8607", "67.0011");
  assert.deepEqual(result._meta.widget.collection, { entity: "air-quality", layout: "general", purpose: "air-quality", total: 1 });
  assert.equal(result._meta.widget.actions, undefined);
  assert.deepEqual(result.structuredContent.data, {
    coord: { lat: 24.86, lon: 67 },
    list: [{ dt: 1795867200, main: { aqi: 4 }, components: { co: 240.5, no: 0, pm2_5: 42.9, pm10: 55 } }],
  });
  assert.equal(result.structuredContent.total, 1);
  assert.match(result.content[0].text, /"main":\{"aqi":4\}/);
  assert.doesNotMatch(JSON.stringify(result), /mock-upstream-credential|fixture-not-for-openweather|private|"other"/);
});

test("missing, blank, nonnumeric, and out-of-range coordinates fail locally without saved samples or defaults", async (t) => {
  const { client, upstream } = await withClient(t, [api], () => Response.json(snapshot));
  for (const [args, badCoordinate] of [
    [{ long: 0, user_raw_prompt: "Use my city" }, "latitude"], [{ lat: 0 }, "longitude"],
    [{ lat: " ", long: 0 }, "latitude"], [{ lat: 0, long: "NaN" }, "longitude"],
    [{ lat: 90.0001, long: 0 }, "latitude"], [{ lat: 0, long: -180.0001 }, "longitude"],
    [{ lat: 0, long: "0x10" }, "longitude"], [{ lat: "Infinity", long: 0 }, "latitude"],
  ]) {
    const result = await call(client, args);
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, new RegExp(badCoordinate));
    assert.equal(result._meta?.ui, undefined);
  }
  assert.equal(upstream.length, 0);
  assert.equal((await call(client, { lat: 0, long: "0" })).isError, undefined);
  assert.equal((await call(client, { lat: -90, long: 180 })).isError, undefined);
  assertOpenWeatherRequest(upstream[0], "0", "0");
  assertOpenWeatherRequest(upstream[1], "-90", "180");
});

test("saved API diagnostic uses the same exact query, reports HTTP status, and rejects missing inputs before fetch", async (t) => {
  const { client, upstream } = await withClient(t, [api], () => Response.json(snapshot));
  const valid = { toolName };
  const receipt = await withRequestUploadFiles(companyId, new Map(), () => call(client, karachi), valid);
  assert.equal(receipt.isError, undefined);
  assert.deepEqual(receipt.content, []);
  assert.deepEqual(valid, { toolName, httpStatus: 200, outcome: "confirmed" });
  assertOpenWeatherRequest(upstream[0], "24.8607", "67.0011");
  const invalid = { toolName };
  await withRequestUploadFiles(companyId, new Map(), () => call(client, { lat: 0 }), invalid);
  assert.deepEqual(invalid, { toolName, outcome: "invalid-input" });
  assert.equal(upstream.length, 1);
});

test("saved upstream authorization is preserved independently of the MCP session token", async (t) => {
  const savedBearer = "mock-saved-bearer";
  const saved = { ...api, authType: "Bearer Token", bearerToken: savedBearer };
  const { client, upstream } = await withClient(t, [saved], () => Response.json(snapshot));
  const result = await mcpRequestContext.run({ authHeader: "Bearer not-the-saved-token" }, () => call(client, karachi));
  assert.equal(result.isError, undefined);
  const diagnostic = { toolName };
  await withRequestUploadFiles(companyId, new Map(), () => call(client, karachi), diagnostic);
  assert.equal(diagnostic.outcome, "confirmed");
  assert.deepEqual(upstream.map(({ options }) => new Headers(options.headers).get("authorization")), [
    `Bearer ${savedBearer}`, `Bearer ${savedBearer}`,
  ]);
});

test("canonical saved longitude and custom input names work when OpenWeather is stored as a full base URL", async (t) => {
  const saved = {
    ...api, baseUrl: `${openWeatherOrigin}${openWeatherPath}?appid=${appId}&long=999&units=metric`, endpoint: "",
    params: [params[0], { key: "lon", inputName: "longitude", type: "number", isDynamic: true }],
  };
  const { client, upstream } = await withClient(t, [saved], () => Response.json(snapshot));
  assert.equal((await call(client, { lat: 0, longitude: 0 })).isError, undefined);
  assert.equal(upstream.length, 1);
  assertOpenWeatherRequest(upstream[0], "0", "0");
});

test("hidden and invalid fields are omitted, while pollutant-only readings survive and rows stay bounded", async (t) => {
  const saved = {
    ...api,
    apiSchema: { ...api.apiSchema, fields: [
      { key: "longitude", path: "coord.lon", hidden: true },
      { key: "index", path: "main.aqi", hidden: true },
      { key: "fine-particles", path: "list[].components.pm2_5", hidden: true },
    ] },
  };
  const { client } = await withClient(t, [saved], () => new Response(JSON.stringify({
    coord: { lat: 0, lon: 0, position: { secret: "hidden-value" } },
    list: [
      { dt: 0, main: { aqi: 1 }, components: { co: 0, o3: "10", no2: -1, pm2_5: 5, dust: 12 } },
      { dt: 1, components: { nh3: 2 } },
      { dt: 2, main: { aqi: 7 }, components: { so2: "2" } },
      ...Array.from({ length: 27 }, (_, i) => ({ dt: i + 3, main: { aqi: 2 }, components: { co: 3, so2: "NONFINITE" } })),
    ],
  }).replaceAll('"NONFINITE"', "1e999"), { headers: { "content-type": "application/json" } }));
  const result = await call(client, { lat: 0, long: 0 });
  assert.equal(result.isError, undefined);
  const { coord, list } = result.structuredContent.data;
  assert.deepEqual(coord, { lat: 0 });
  assert.equal(result.structuredContent.total, 23);
  assert.equal(list.length, 23); // Sampling examines the first 24 upstream rows, skipping the invalid one.
  assert.deepEqual(list.slice(0, 2), [{ dt: 0, components: { co: 0 } }, { dt: 1, components: { nh3: 2 } }]);
  assert.deepEqual(list.at(-1), { dt: 23, components: { co: 3 } });
  assert.ok(list.every(({ main }) => main === undefined));
  assert.doesNotMatch(result.content[0].text, /hidden-value|"pm2_5"|"dust"|"so2"|"aqi"/);
});

test("invalid AQI without valid components returns no readings, once, and never defaults to Good", async (t) => {
  const { client, upstream } = await withClient(t, [api], () => Response.json({
    coord: { lat: 0, lon: 0 },
    list: [null, {}, { dt: 10 }, { main: { aqi: 0 } }, { main: { aqi: 6 } }, { main: { aqi: 2.5 } }, { main: { aqi: "1" } }],
  }));
  const result = await call(client, { lat: 0, long: 0 });
  assert.equal(result.isError, undefined);
  assert.equal(result._meta?.ui, undefined);
  assert.deepEqual(result.structuredContent.data, { coord: { lat: 0, lon: 0 }, list: [] });
  assert.equal(result.structuredContent.total, 0);
  assert.match(result.content[0].text, /No valid air quality measurements/);
  assert.doesNotMatch(result.content[0].text, /\bGood\b|"aqi"/);
  assert.equal(upstream.length, 1);
});

test("neither provider error bodies nor fetch failures leak the saved request URL", async (t) => {
  const log = t.mock.method(console, "log", () => {});
  const error = t.mock.method(console, "error", () => {});
  const fullUrl = `${openWeatherOrigin}${openWeatherPath}?appid=${appId}`;
  const saved = { ...api, baseUrl: fullUrl, endpoint: "" };
  const { client, upstream } = await withClient(t, [saved], (url) => {
    if (url.searchParams.get("lat") === "0") throw new Error(`Fetch failed for ${url}`);
    return Response.json({ message: `Invalid key: ${url}` }, { status: 401 });
  });
  const rejected = await call(client, karachi);
  const failed = await call(client, { lat: 0, long: 0 });
  assert.equal(rejected.isError, true);
  assert.match(rejected.content[0].text, /could not authenticate/);
  assert.equal(failed.isError, true);
  assert.match(failed.content[0].text, /could not be reached/);
  assert.equal(upstream.length, 2);
  const logs = [...log.mock.calls, ...error.mock.calls].map(({ arguments: args }) => args);
  assert.doesNotMatch(JSON.stringify([rejected, failed, logs]), /mock-upstream-credential|api\.openweathermap\.org\/data\/2\.5\/air_pollution/);
});

test("a different host or path suffix keeps its registered long and units query names", async (t) => {
  const unrelated = { ...api, id: "other-host", mcpToolName: "other_host", baseUrl: "https://fixture.invalid" };
  const forecast = { ...api, id: "other-path", mcpToolName: "other_path", endpoint: `${openWeatherPath}/forecast` };
  const { client, upstream } = await withClient(t, [unrelated, forecast], () => Response.json({ coord: { lat: 1, lon: 2 }, list: [{ id: 1 }] }));
  for (const name of ["other_host", "other_path"]) {
    const result = await call(client, karachi, name);
    assert.equal(result.isError, undefined);
    assert.notEqual(result._meta?.widget?.collection?.purpose, "air-quality");
  }
  assert.equal(upstream.length, 2);
  assert.deepEqual(upstream.map(({ url }) => [url.origin, url.pathname]), [
    ["https://fixture.invalid", openWeatherPath], [openWeatherOrigin, `${openWeatherPath}/forecast`],
  ]);
  for (const { url } of upstream) {
    assert.equal(url.searchParams.get("long"), "67.0011");
    assert.equal(url.searchParams.get("lon"), null);
    assert.equal(url.searchParams.get("units"), "metric");
  }
});
