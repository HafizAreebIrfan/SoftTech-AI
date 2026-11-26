import { post } from "./httpClient";
import { env } from "../../infrastructure/config/env";
import type { CompanySnapshot, SavedApi } from "../../domain/company/companySnapshot";

export async function importCompanyApis(company: CompanySnapshot, apis: Record<string, unknown>[]) {
  const base = env.isDev ? env.apiBaseUrlLocal : env.apiBaseUrl;
  const response = await post(`${base}/api/companies/${encodeURIComponent(company._id)}/api-management`, {
    action: "import", expectedUpdatedAt: company.updatedAt, apis,
  }, { skipRedirect: true, silent: true });
  if (!response?.success || !response.data) throw new Error(response?.message || "The imported APIs were not saved.");
  return response;
}

export async function manageCompanyApi(company: CompanySnapshot, action: "create" | "update" | "delete", api?: SavedApi, changes?: Record<string, unknown>) {
  const base = env.isDev ? env.apiBaseUrlLocal : env.apiBaseUrl;
  const identity = api?.id || api?._id ? { apiId: String(api.id || api._id) } : { mcpToolName: api?.mcpToolName };
  const response = await post(`${base}/api/companies/${encodeURIComponent(company._id)}/api-management`, {
    action, expectedUpdatedAt: company.updatedAt, ...identity, ...(changes ? { changes } : {}),
  }, { skipRedirect: true, silent: true });
  if (!response?.success || !response.data) throw new Error(response?.message || "The API configuration was not saved.");
  return response;
}
