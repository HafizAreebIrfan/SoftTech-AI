import { CompanyModel } from "../../../models/companies/register/companyinfo";
import { ICompanyRepository } from "../../../../../application/ports/companies/register/companyregisterrepository";
import { ICompany } from "../../../../../domain/types/company.types";

export function createCompanyRepository(): ICompanyRepository {
  return {
    async create(companyData: ICompany): Promise<any> {
      return await CompanyModel.create(companyData);
    },

    async findById(companyId: string): Promise<any> {
      return await CompanyModel.findById(companyId).lean();
    },

    async findByEmail(email: string): Promise<any> {
      const normalizedEmail = (email || "").trim().toLowerCase();
      const escaped = normalizedEmail.replace(/[-\[\]{}()*+?.,\\^$|#\s]/g, "\\$&");
      return await CompanyModel.findOne({ email: { $regex: new RegExp("^" + escaped + "$", "i") } }).lean();
    },

    async update(companyId: string, updates: Partial<ICompany>): Promise<any> {
      return await CompanyModel.findByIdAndUpdate(companyId, updates, {
        returnDocument: "after",
      }).lean();
    },

    async updatePlanSelectionIfCurrent(companyId, expectedUpdatedAt, updates): Promise<any> {
      // Null matches both absent and null timestamps on legacy documents. Every
      // successful write advances the version even when requests share a clock tick.
      const updatedAt = new Date(Math.max(
        updates.planSelection.requestedAt.getTime(),
        (expectedUpdatedAt?.getTime() ?? 0) + 1,
      ));
      return await CompanyModel.findOneAndUpdate(
        { _id: companyId, updatedAt: expectedUpdatedAt ?? null },
        { $set: { ...updates, updatedAt } },
        { returnDocument: "after", runValidators: true, timestamps: false },
      ).lean();
    },

    async updateApisIfCurrent(companyId, expectedUpdatedAt, apis, updates): Promise<any> {
      return await CompanyModel.findOneAndUpdate(
        { _id: companyId, updatedAt: expectedUpdatedAt ?? null },
        { $set: { ...updates, apis, updatedAt: new Date(Math.max(Date.now(), (expectedUpdatedAt?.getTime() ?? 0) + 1)) } },
        { returnDocument: "after", runValidators: true, timestamps: false },
      ).lean();
    },

    async advanceDashboardOnboarding(companyId: string, step: number): Promise<any> {
      const done = step >= 4;
      const update = done
        ? {
            $max: { dashboardOnboardingStep: 3 },
            $set: { isDashboardOnboardingDone: true, onBoarding: false, updatedAt: new Date() },
          }
        : {
            $max: { dashboardOnboardingStep: step },
            $set: { updatedAt: new Date() },
          };
      return await CompanyModel.findByIdAndUpdate(companyId, update, {
        returnDocument: "after",
      }).lean();
    },

    async findTopCompanies(limit: number): Promise<any> {
      return await CompanyModel.find({})
        .sort({ totalSpent: -1, createdAt: -1 })
        .limit(limit)
        .lean();
    },

    async findLatestCompanies(limit: number): Promise<any> {
      return await CompanyModel.find({})
        .sort({ createdAt: -1 })
        .limit(limit)
        .lean();
    },

    async findAllCompanies(): Promise<any> {
      return await CompanyModel.find({}).sort({ createdAt: -1 }).lean();
    },
  };
}
