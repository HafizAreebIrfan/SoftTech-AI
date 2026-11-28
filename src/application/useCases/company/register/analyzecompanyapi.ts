import { ICompanyRepository } from "../../../ports/companies/register/companyregisterrepository";
import { analyzeApiResponse } from "../../../../infrastructure/mcp/schema_analyzer/analyzer";
import { isStaleOrInvalidDescription } from "../../../../infrastructure/mcp/tools/RegisterCompanyTools/mcpDescriptionGenerator";
import { ApiDetailsConflictError, buildInputFieldMap, buildOutputFieldMap } from "./companyapidetails";
import { redactCredentialLikeKeys } from "../../../services/ai/simulationanswerservice";

export class DashboardSampleAnalysisError extends Error {
  constructor(message: string, public readonly status = 422) { super(message); }
}

export async function analyzeSingleApi(
  companyRepository: ICompanyRepository,
  companyId: string,
  apiIndex: number,
  sampleResponse?: any,
  apiId?: unknown,
  expectedUpdatedAt?: unknown,
): Promise<any> {
  const company = await companyRepository.findById(companyId);
  const apis = company?.apis;
  const targetApi = Number.isSafeInteger(apiIndex) && apiIndex >= 0 ? apis?.[apiIndex] : undefined;
  const dashboardSample = expectedUpdatedAt !== undefined;
  const guarded = apiId !== undefined || dashboardSample;

  if (dashboardSample && (typeof expectedUpdatedAt !== "string" ||
      !Number.isFinite(Date.parse(expectedUpdatedAt)) || !company?.updatedAt ||
      Date.parse(expectedUpdatedAt) !== new Date(company.updatedAt).getTime())) throw new ApiDetailsConflictError();

  if (guarded) {
    const getId = (api: typeof targetApi) => String(api?.id || (api as { _id?: unknown })?._id || "");
    if (typeof apiId !== "string" || !apiId.trim() || getId(targetApi) !== apiId ||
        (dashboardSample && apis?.filter((api) => getId(api) === apiId).length !== 1)) {
      throw new ApiDetailsConflictError();
    }
    // Guarded callers must not fall back to saving an unchecked snapshot.
    if (!companyRepository.updateApisIfCurrent) throw new ApiDetailsConflictError();
  }
  if (!targetApi) {
    throw new Error(`API at index ${apiIndex} not found for company ${companyId}`);
  }

  if (dashboardSample && (typeof sampleResponse !== "string" || !sampleResponse.trim() || Buffer.byteLength(sampleResponse) > 250_000)) {
    throw new DashboardSampleAnalysisError("Provide sample JSON of 250 KB or less to analyze.");
  }
  let sample = dashboardSample ? sampleResponse : sampleResponse || targetApi.sampleResponse || (targetApi as any).sampleresponse;

  if (!dashboardSample && !sample && targetApi.bodyMode !== "multipart" && (targetApi.method || "GET").toUpperCase() === "GET" && targetApi.baseUrl && targetApi.endpoint) {
    try {
      const fullUrl = targetApi.baseUrl.replace(/\/+$/, "") + "/" + targetApi.endpoint.replace(/^\/+/, "").replace(/\{[^}]+\}/g, "1");
      const resp = await fetch(fullUrl, {
        headers: {
          ...(targetApi.authHeader ? { Authorization: targetApi.authHeader } : {}),
          ...(targetApi.bearerToken ? { Authorization: `Bearer ${targetApi.bearerToken}` } : {}),
          ...(targetApi.apiKey ? { "x-api-key": targetApi.apiKey } : {}),
        },
      });
      if (resp.ok) {
        sample = await resp.json();
      }
    } catch (fetchErr) {
      console.warn("Live fetch for sample response failed:", fetchErr);
    }
  }

  if (!sample) {
    throw new Error("No sample response provided or stored to analyze.");
  }

  let parsedSample: unknown;
  try { parsedSample = typeof sample === "string" ? JSON.parse(sample) : sample; }
  catch (error) {
    if (dashboardSample) throw new DashboardSampleAnalysisError("Enter valid JSON for the sample response.");
    throw error;
  }
  const generatedSchema = await analyzeApiResponse(dashboardSample ? redactCredentialLikeKeys(parsedSample) : parsedSample, {
    apiName: targetApi.name,
    endpoint: dashboardSample ? targetApi.endpoint?.split("?", 1)[0] : targetApi.endpoint,
  });
  if (dashboardSample && !generatedSchema) throw new DashboardSampleAnalysisError("The schema analyzer is unavailable. You can still save the sample without analyzing.", 503);

  const analyzedApi = {
    ...targetApi,
    sampleresponse: parsedSample,
    sampleResponse: dashboardSample && (parsedSample === null || typeof parsedSample === "string") ? sample : parsedSample,
    apiSchema: generatedSchema as any,
    inputFieldMap: buildInputFieldMap(targetApi),
    outputFieldMap: buildOutputFieldMap({ ...targetApi, apiSchema: generatedSchema }),
    isAnalyzed: true,
    ...(!dashboardSample && targetApi.bodyMode !== "multipart" ? { isTested: true } : {}),
  };
  if (generatedSchema?.toolDescription && !isStaleOrInvalidDescription(generatedSchema.toolDescription)) {
    analyzedApi.mcpDescription = generatedSchema.toolDescription;
  }

  const updatedApis = apis.map((api, index) => index === apiIndex ? analyzedApi : api);
  if (companyRepository.updateApisIfCurrent && (guarded || apis.some((api) => api.bodyMode === "multipart"))) {
    // Analysis can outlive a bulk save or reorder. Never write back a stale snapshot.
    if (!await companyRepository.updateApisIfCurrent(companyId, company.updatedAt, updatedApis)) throw new ApiDetailsConflictError();
  } else await companyRepository.update(companyId, {
    apis: updatedApis,
    updatedAt: new Date(),
  });

  return {
    apiIndex,
    apiSchema: generatedSchema,
    api: analyzedApi,
  };
}
