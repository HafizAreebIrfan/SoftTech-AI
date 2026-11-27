import { ICompanyRepository } from "../../../ports/companies/register/companyregisterrepository";
import { analyzeApiResponse } from "../../../../infrastructure/mcp/schema_analyzer/analyzer";
import { isStaleOrInvalidDescription } from "../../../../infrastructure/mcp/tools/RegisterCompanyTools/mcpDescriptionGenerator";
import { ApiDetailsConflictError, buildInputFieldMap, buildOutputFieldMap } from "./companyapidetails";

export async function analyzeSingleApi(
  companyRepository: ICompanyRepository,
  companyId: string,
  apiIndex: number,
  sampleResponse?: any,
  apiId?: unknown,
): Promise<any> {
  const company = await companyRepository.findById(companyId);
  const apis = company?.apis;
  const targetApi = Number.isSafeInteger(apiIndex) && apiIndex >= 0 ? apis?.[apiIndex] : undefined;
  const guarded = apiId !== undefined;

  if (guarded) {
    const savedId = targetApi?.id ?? (targetApi as { _id?: unknown })?._id;
    if (typeof apiId !== "string" || !apiId.trim() || savedId == null || String(savedId) !== apiId) {
      throw new ApiDetailsConflictError();
    }
    // Guarded callers must not fall back to saving an unchecked snapshot.
    if (!companyRepository.updateApisIfCurrent) throw new ApiDetailsConflictError();
  }
  if (!targetApi) {
    throw new Error(`API at index ${apiIndex} not found for company ${companyId}`);
  }

  let sample = sampleResponse || targetApi.sampleResponse || (targetApi as any).sampleresponse;

  if (!sample && targetApi.bodyMode !== "multipart" && (targetApi.method || "GET").toUpperCase() === "GET" && targetApi.baseUrl && targetApi.endpoint) {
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

  const parsedSample = typeof sample === "string" ? JSON.parse(sample) : sample;
  const generatedSchema = await analyzeApiResponse(parsedSample, {
    apiName: targetApi.name,
    endpoint: targetApi.endpoint,
  });

  const analyzedApi = {
    ...targetApi,
    sampleresponse: parsedSample,
    sampleResponse: parsedSample,
    apiSchema: generatedSchema as any,
    inputFieldMap: buildInputFieldMap(targetApi),
    outputFieldMap: buildOutputFieldMap({ ...targetApi, apiSchema: generatedSchema }),
    isAnalyzed: true,
    ...(targetApi.bodyMode !== "multipart" ? { isTested: true } : {}),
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
