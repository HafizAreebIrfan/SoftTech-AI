import mongoose, { Document, Model } from "mongoose";
import { ApiSchema } from "./apischema";
import { UiPreferenceSchema } from "./uipreferenceschema";
import { Hashpassword, comparePassword } from "../../../../../infrastructure/middlewares/SecurityMiddleware/bcrypt";
import { ICompanyForgotPassword, CompanyForgotPasswordFields } from "../forgetPassword/companyForgotPasswordInfo";

import {
  BILLING_PERIODS, PLAN_NAMES, PLAN_SELECTION_STATUSES, PLAN_CONTACT_LIMITS,
  PLAN_IDEMPOTENCY_KEY_PATTERN, BILLING_CONTACT_TEXT_PATTERN, BILLING_CONTACT_EMAIL_PATTERN,
} from "../../../../../domain/plans/planCatalog";
import type { BillingPeriod } from "../../../../../domain/plans/planCatalog";
import type { CompanyBillingContact, CompanyPlanSelection } from "../../../../../domain/types/company.types";

export type CompanyRole = "admin" | "company" | "user";

// Optional embedded schemas have no defaults: reading legacy rows does not
// manufacture an active subscription, request, or activation timestamp.
const BillingContactSchema = new mongoose.Schema<CompanyBillingContact>({
  name: { type: String, required: true, trim: true, maxlength: PLAN_CONTACT_LIMITS.name, match: BILLING_CONTACT_TEXT_PATTERN },
  email: { type: String, required: true, trim: true, lowercase: true, maxlength: PLAN_CONTACT_LIMITS.email, match: BILLING_CONTACT_EMAIL_PATTERN },
  company: { type: String, trim: true, minlength: 1, maxlength: PLAN_CONTACT_LIMITS.company, match: BILLING_CONTACT_TEXT_PATTERN },
}, { _id: false, strict: "throw" });

const PlanSelectionSchema = new mongoose.Schema<CompanyPlanSelection>({
  plan: { type: String, enum: PLAN_NAMES, required: true },
  billingPeriod: { type: String, enum: BILLING_PERIODS, required: true },
  status: { type: String, enum: PLAN_SELECTION_STATUSES, required: true },
  requestedAt: { type: Date, required: true },
  idempotencyKey: { type: String, required: true, minlength: 36, maxlength: 36, lowercase: true, match: PLAN_IDEMPOTENCY_KEY_PATTERN },
  billingContact: { type: BillingContactSchema, required: false },
}, { _id: false, strict: "throw" });

export interface ICompanyDocument extends Document, ICompanyForgotPassword {
  role: CompanyRole;
  companyName: string;
  mcpSlug?: string;
  email: string;
  password?: string;
  phone?: string;
  apis?: any[];
  authStrategy?: any;
  uiPreference?: any;
  googleMapsApiKey?: string;
  totalSpent?: number;
  currentPlan?: string | null;
  planStatus?: "active" | "inactive";
  currentBillingPeriod?: BillingPeriod;
  planActivatedAt?: Date;
  planSelection?: CompanyPlanSelection;
  onBoarding?: boolean;
  onboardingStep: number;
  /** Dashboard onboarding step: 1=MCP, 2=Plans, 3=Deploy (never 4). */
  dashboardOnboardingStep: number;
  isSignupOnboardingDone: boolean;
  signupOnboardingStep: number;
  isDashboardOnboardingDone: boolean;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ICompanyModel extends Model<ICompanyDocument> {
  login(email: string, password: string): Promise<ICompanyDocument>;
}

const CompanySchema = new mongoose.Schema<ICompanyDocument, ICompanyModel>(
  {
    companyName: { type: String, required: true },
    mcpSlug: {
      type: String,
      unique: true,
      sparse: true,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9-]+$/,
    },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    phone: { type: String },
    apis: [ApiSchema],
    authStrategy: { type: mongoose.Schema.Types.Mixed, default: null },
    uiPreference: UiPreferenceSchema,
    googleMapsApiKey: { type: String, default: "" },
    totalSpent: { type: Number, default: 0 },
    currentPlan: { type: String, default: null },
    planStatus: { type: String, enum: ["active", "inactive"], required: false },
    currentBillingPeriod: { type: String, enum: BILLING_PERIODS, required: false },
    planActivatedAt: { type: Date, required: false },
    planSelection: { type: PlanSelectionSchema, required: false },
    onBoarding: { type: Boolean, default: true },
    onboardingStep: { type: Number, default: 1 },
    dashboardOnboardingStep: { type: Number, default: 1 },
    isSignupOnboardingDone: { type: Boolean, default: false },
    signupOnboardingStep: { type: Number, default: 1 },
    isDashboardOnboardingDone: { type: Boolean, default: false },
    status: {
      type: String,
      default: "draft",
    },
    role: {
      type: String,
      enum: ["admin", "company", "user"],
      default: "company",
    },
    ...CompanyForgotPasswordFields,
  },
  { timestamps: true },
);

CompanySchema.pre<ICompanyDocument>("save", async function () {
  if (this.isModified("password") && this.password) {
    this.password = await Hashpassword(this.password);
  }
});

CompanySchema.statics.login = async function (email: string, password: string) {
  const normalizedEmail = (email || "").trim().toLowerCase();
  const escaped = normalizedEmail.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, "\\$&");
  const company = await this.findOne({
    email: { $regex: new RegExp("^" + escaped + "$", "i") },
  });
  if (!company) {
    throw new Error("Invalid credentials");
  }
  const isMatch = await comparePassword(password, company.password);
  if (!isMatch) {
    throw new Error("Invalid credentials");
  }
  return company;
};

export const CompanyModel = mongoose.model<ICompanyDocument, ICompanyModel>(
  "CompanyModel",
  CompanySchema,
  "companymodels"
);

export default CompanyModel;
