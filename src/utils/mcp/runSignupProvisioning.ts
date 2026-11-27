import { analyzeSingleCompanyApi, completeSignupOnboardingApi, saveCompanyUiSelection } from "../../adapters/api/authApi";
import { signupApiFailure } from "../../domain/company/signupApiConfigurationError";
import { useAuthStore } from "../../infrastructure/store/authStore";
import { useSignupStore } from "../../infrastructure/store/signupStore";
import type { ApiConnection } from "../../interfaces/auth/signup.interface";
import type { SignupProvisioningCallbacks } from "../../interfaces/auth/signupRecovery.interface";

export async function runSignupProvisioning({ isMounted, updateStep, onSuccess, onFailure }: SignupProvisioningCallbacks) {
  const draft = useSignupStore.getState();
  const session = useAuthStore.getState();
  const companyId = draft.companyId;
  if (!companyId || !session.isAuthenticated || session.user?.id !== companyId) return;

  const sameWorkspace = () => isMounted() && useSignupStore.getState().companyId === companyId && useAuthStore.getState().user?.id === companyId;
  const draftChanged = () => useSignupStore.getState().apisList !== draft.apisList;
  let activeStep = 0;
  let activeApiIndex: number | undefined;
  const begin = (index: number) => { activeStep = index; updateStep(index, "active"); };

  try {
    begin(0);
    const saved = await draft.saveApiConfiguration({ forProvisioning: true });
    if (!sameWorkspace()) return;
    if (draftChanged()) throw new Error();
    updateStep(0, "completed", "API configuration saved.");

    begin(1);
    const draftById = new Map(draft.apisList.map((api, index) => [api.id, { api, index }]));
    const prepared: ApiConnection[] = [];
    for (const [savedIndex, savedApi] of (saved.apis ?? []).entries()) {
      activeApiIndex = undefined;
      const id = savedApi.id || savedApi._id;
      const row = id ? draftById.get(id) : undefined;
      if (!id || !row) throw new Error("The saved API list does not match the current draft.");
      activeApiIndex = row.index;
      const api = { ...row.api, bodyMode: savedApi.bodyMode ?? row.api.bodyMode, apiSchema: savedApi.apiSchema };
      // Form-data tools use the saved input contract and return a status receipt, not an analyzed widget.
      if (api.bodyMode !== "multipart" && !api.apiSchema && savedApi.sampleResponse) {
        updateStep(1, "active", `Analyzing API #${row.index + 1} (${api.apiName})…`);
        const sample = typeof savedApi.sampleResponse === "string" ? savedApi.sampleResponse : JSON.stringify(savedApi.sampleResponse);
        const response = await analyzeSingleCompanyApi(companyId, savedIndex, sample, id);
        if (!sameWorkspace()) return;
        if (draftChanged() || !response?.success || !response.data?.apiSchema) throw new Error();
        api.apiSchema = response.data.apiSchema;
      }
      prepared.push(api);
    }
    activeApiIndex = undefined;
    const ready = prepared.filter((api) => api.bodyMode !== "multipart" && api.apiSchema).length;
    updateStep(1, "completed", ready ? `${ready} of ${prepared.length} APIs have response schemas.` : "No response schemas to prepare.");

    begin(2);
    const preferences = await saveCompanyUiSelection(companyId, {
      layout: draft.selectedLayout || "dashboard",
      themeColor: draft.selectedThemeColor || "#6366f1",
      audienceDefault: draft.selectedAudienceDefault || "customer",
    });
    if (!sameWorkspace()) return;
    if (draftChanged() || !preferences?.success || preferences.data?._id !== companyId) throw new Error();
    updateStep(2, "completed", "Widget preferences saved.");

    begin(3);
    const completed = await completeSignupOnboardingApi(companyId);
    if (!sameWorkspace()) return;
    if (!completed?.success || completed.data?.isSignupOnboardingDone !== true) throw new Error();
    useAuthStore.getState().setAuth({ ...preferences.data, ...completed.data });
    useSignupStore.getState().setSignupOnboardingDone(true);
    updateStep(3, "completed", "Signup setup is complete.");
    onSuccess(prepared);
  } catch (error) {
    if (!sameWorkspace()) return;
    const message = activeStep === 0 ? "The API configuration could not be saved. Review your draft or retry setup."
      : activeStep === 1 ? "Response schema analysis could not be completed."
      : activeStep === 2 ? "Widget preferences could not be saved."
      : "Signup completion could not be confirmed. Retry setup before opening the dashboard.";
    const details = draftChanged() ? { message: "The draft changed during setup. Save the current API configuration and try again.", issues: [] }
      : activeStep === 0 ? signupApiFailure(error, draft.apisList.length, message) : { message, issues: [] };
    if (!draftChanged() && activeApiIndex !== undefined) details.issues = [{ apiIndex: activeApiIndex, message: "Check this API’s response sample or retry the analysis." }];
    updateStep(activeStep, "failed", details.message);
    onFailure({ ...details, apis: draft.apisList, apiRelated: activeStep < 2 });
  }
}
