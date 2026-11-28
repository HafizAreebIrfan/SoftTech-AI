import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const dist = process.env.BACKEND_TEST_BUILD_DIR || fileURLToPath(new URL("../dist", import.meta.url));
const { manageCompanyApi } = require(path.join(dist, "application/useCases/company/register/managecompanyapi.js"));
const revision = "2026-11-28T12:00:00.000Z";
const enabled = { isWidgetEnabled: true, isMapViewEnabled: true, uiConfig: { uiEnabled: true, mapEnabled: true, uiType: "auto", inlineEdit: { partialUpdates: true } } };
const workItem = { id: "work", mcpToolName: "read_work", authType: "Bearer Token", bearerToken: "fixture-only-credential", params: [], ...enabled };
const legacy = { mcpToolName: "read_legacy", baseUrl: "https://fixture.invalid", endpoint: "/records", ...enabled };
const upload = { id: "upload", mcpToolName: "attachment", bodyMode: "multipart", ...enabled };

const action = (updates, extra = {}) => ({ action: "update-display", expectedUpdatedAt: revision, updates, ...extra });
function fixture(apis = [workItem, legacy, upload], acceptsWrite = true) {
  const company = { _id: "fixture", apis: structuredClone(apis), updatedAt: new Date(revision) };
  const observed = { reads: 0, writes: 0 };
  return { company, observed, repository: {
    findById: async (id) => { assert.equal(id, "fixture"); observed.reads++; return company; },
    updateApisIfCurrent: async (id, expectedUpdatedAt, list) => {
      assert.equal(id, "fixture");
      assert.equal(expectedUpdatedAt.toISOString(), revision);
      observed.writes++;
      return acceptsWrite ? { ...company, apis: list, updatedAt: new Date(Date.parse(revision) + 1) } : null;
    },
  } };
}

test("several display changes use one read and one revision-guarded write", async () => {
  const { company, repository, observed } = fixture();
  const result = await manageCompanyApi(repository, company._id, action([
    { apiId: "work", isWidgetEnabled: false }, { mcpToolName: "read_legacy", isMapViewEnabled: false },
  ]));
  assert.deepEqual(observed, { reads: 1, writes: 1 });
  assert.equal(company.apis[0].isWidgetEnabled, true, "the saved snapshot is not mutated");
  assert.deepEqual(result.apis, [
    { ...workItem, isWidgetEnabled: false, uiConfig: { ...workItem.uiConfig, uiEnabled: false } },
    { ...legacy, isMapViewEnabled: false, uiConfig: { ...legacy.uiConfig, mapEnabled: false } },
    upload,
  ]);
});

test("no-op display saves do not rewrite the company", async () => {
  const { company, repository, observed } = fixture();
  assert.equal(await manageCompanyApi(repository, company._id, action([{ apiId: "work", isWidgetEnabled: true }])), company);
  assert.deepEqual(observed, { reads: 1, writes: 0 });
});

test("an invalid or ambiguous row aborts the whole batch", async () => {
  for (const [row, status] of [
    [{ apiId: "missing", isWidgetEnabled: false }, 409],
    [{ apiId: "work", isMapViewEnabled: false }, 422],
    [{ apiId: "upload", isWidgetEnabled: false }, 422],
    [{ mcpToolName: "read_legacy", isMapViewEnabled: "false" }, 422],
    [{ mcpToolName: "read_legacy", isWidgetEnabled: false, headers: [] }, 422],
    [{ apiId: "work", mcpToolName: "read_legacy", isWidgetEnabled: false }, 422],
  ]) {
    const { company, repository, observed } = fixture();
    await assert.rejects(manageCompanyApi(repository, company._id, action([{ apiId: "work", isWidgetEnabled: false }, row])), { status });
    assert.equal(observed.writes, 0);
    assert.equal(company.apis[0].isWidgetEnabled, true);
  }
  const dup = fixture([workItem, { ...workItem, mcpToolName: "another" }]);
  await assert.rejects(manageCompanyApi(dup.repository, "fixture", action([{ apiId: "work", isWidgetEnabled: false }])), { status: 409 });
  assert.equal(dup.observed.writes, 0);
});

test("stale revisions and concurrent edits are reported without an automatic retry", async () => {
  const { repository, observed } = fixture(undefined, false);
  const updates = [{ apiId: "work", isWidgetEnabled: false }];
  await assert.rejects(manageCompanyApi(repository, "fixture", action(updates, { expectedUpdatedAt: "2025-01-01T00:00:00Z" })), { status: 409 });
  assert.equal(observed.writes, 0);
  await assert.rejects(manageCompanyApi(repository, "fixture", action(updates)), { status: 409 });
  assert.equal(observed.writes, 1);
});
