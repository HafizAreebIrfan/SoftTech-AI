import { ICompany } from "../../../../domain/types/company.types";

export type CompanyPlanSelectionUpdate = Pick<ICompany,
  "currentPlan" | "planStatus" | "currentBillingPeriod" | "planActivatedAt"
> & { planSelection: NonNullable<ICompany["planSelection"]> };

export interface ICompanyRepository {
  create(companyData: ICompany): Promise<ICompany>;
  findById(companyId: string): Promise<ICompany | null>;
  findByEmail(email: string): Promise<ICompany | null>;
  update(companyId: string, updates: Partial<ICompany>): Promise<ICompany | null>;
  /** Atomic, timestamp-guarded write; undefined also supports legacy rows without timestamps. */
  updatePlanSelectionIfCurrent?(companyId: string, expectedUpdatedAt: Date | undefined, updates: CompanyPlanSelectionUpdate): Promise<ICompany | null>;
  updateApisIfCurrent?(companyId: string, expectedUpdatedAt: Date | undefined, apis: NonNullable<ICompany["apis"]>, updates?: Partial<Pick<ICompany, "onboardingStep" | "authStrategy" | "googleMapsApiKey">>): Promise<ICompany | null>;
  advanceDashboardOnboarding?(companyId: string, step: number): Promise<ICompany | null>;
  findTopCompanies?(limit: number): Promise<ICompany[] | null>;
  findLatestCompanies(limit: number): Promise<ICompany[] | null>;
  findAllCompanies(): Promise<ICompany[] | null>;
}

export function createCompanyRepositoryPort(repository: ICompanyRepository): ICompanyRepository {
  if (!repository.create) throw new Error("create function is required");
  if (!repository.findById) throw new Error("findById function is required");
  if (!repository.findByEmail) throw new Error("findByEmail function is required");
  if (!repository.update) throw new Error("update function is required");
  if (!repository.findLatestCompanies) throw new Error("findLatestCompanies function is required");
  if (!repository.findAllCompanies) throw new Error("findAllCompanies function is required");

  return repository;
}
