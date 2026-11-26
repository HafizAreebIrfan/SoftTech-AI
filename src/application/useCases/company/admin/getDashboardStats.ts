import { ICompanyRepository } from "../../../ports/companies/register/companyregisterrepository";
import PaymentModel from "../../../../adapters/persistence/models/companies/billing/paymentinfo";

const recordedYear = (value: unknown): number | null => {
  const date = value instanceof Date
    ? value
    : typeof value === "string" || typeof value === "number"
      ? new Date(value)
      : null;
  return date && Number.isFinite(date.getTime()) ? date.getUTCFullYear() : null;
};

export function summarizeAdminRecords(companies: any[], payments: any[], now = new Date()) {
  const statusCounts = new Map<string, number>();
  const paymentTotalsByCurrency: Record<string, number> = {};
  const revenueByCurrencyAndYear: Record<string, Record<number, number>> = {};
  const companyGrowthByYear: Record<number, number> = {};
  let publishedCompanies = 0;
  let onboardingCompanies = 0;
  let onboardingStatusUnknown = 0;
  let paymentRecords = 0;
  let invalidPaymentRecords = 0;

  for (const company of companies) {
    const status = typeof company?.status === "string" && company.status ? company.status : "not_recorded";
    statusCounts.set(status, (statusCounts.get(status) ?? 0) + 1);
    if (status === "published") publishedCompanies++;
    if (typeof company?.isDashboardOnboardingDone === "boolean") {
      if (!company.isDashboardOnboardingDone) onboardingCompanies++;
    } else if (typeof company?.onBoarding === "boolean") {
      if (company.onBoarding) onboardingCompanies++;
    } else onboardingStatusUnknown++;
    const year = recordedYear(company?.createdAt);
    if (year !== null) companyGrowthByYear[year] = (companyGrowthByYear[year] ?? 0) + 1;
  }

  for (const payment of payments) {
    if (!payment || typeof payment !== "object" || Array.isArray(payment) || typeof payment.status !== "string") {
      invalidPaymentRecords++;
      continue;
    }
    if (payment.status !== "succeeded") continue;
    paymentRecords++;
    if (typeof payment.amount !== "number" || !Number.isFinite(payment.amount) || payment.amount < 0) {
      invalidPaymentRecords++;
      continue;
    }
    const currency = typeof payment.currency === "string" && payment.currency.length === 3 && /^[A-Z]{3}$/i.test(payment.currency) ? payment.currency.toUpperCase() : "UNKNOWN";
    paymentTotalsByCurrency[currency] = (paymentTotalsByCurrency[currency] ?? 0) + payment.amount;
    const year = recordedYear(payment.paidAt);
    if (year !== null) {
      const years = revenueByCurrencyAndYear[currency] ||= {};
      years[year] = (years[year] ?? 0) + payment.amount;
    }
  }

  const currencies = Object.keys(paymentTotalsByCurrency);
  const single = currencies.length === 1 && currencies[0] !== "UNKNOWN" ? currencies[0] : null;
  // Unknown currencies and incomplete records cannot form a trustworthy scalar total.
  const canSummarize = invalidPaymentRecords === 0 && (currencies.length === 0 || single !== null);
  const revenueByYear = canSummarize && single ? revenueByCurrencyAndYear[single] || {} : {};
  return {
    totalCompanies: companies.length,
    publishedCompanies,
    onboardingCompanies,
    onboardingStatusUnknown,
    statusBreakdown: Object.fromEntries(statusCounts),
    companyGrowthByYear,
    lifetimeEarnings: canSummarize ? single ? paymentTotalsByCurrency[single] : 0 : null,
    revenueThisYear: canSummarize ? revenueByYear[now.getUTCFullYear()] ?? 0 : null,
    revenueByYear,
    paymentTotalsByCurrency,
    revenueByCurrencyAndYear,
    paymentCurrency: single,
    paymentRecords,
    invalidPaymentRecords,
    paymentProvenance: "Recorded succeeded payments; not independently verified provider settlements.",
  };
}

export async function getDashboardStats(repository: ICompanyRepository) {
  const [companies, payments] = await Promise.all([
    repository.findAllCompanies(),
    PaymentModel.find({ status: "succeeded" }).lean(),
  ]);
  if (!Array.isArray(companies) || !Array.isArray(payments)) throw new Error("Dashboard records are unavailable.");
  return summarizeAdminRecords(companies, payments);
}
