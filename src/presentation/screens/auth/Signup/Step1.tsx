import React, { FC, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "@tanstack/react-form";
import { useNavigate } from "@tanstack/react-router";
import { motion } from "motion/react";
import { useThemeStore, useSignupStore, useAuthStore } from "../../../../hooks";
import { registerCompanyInfo } from "../../../../adapters/api/authApi";
import { useErrorStore } from "../../../../infrastructure/store/errorStore";
import {
  EmailIcon,
  LockIcon,
  EyeIcon,
  EyeOffIcon,
  BuildingIcon,
  GlobeIcon,
  DevicesIcon,
} from "../../../../assets/icons";
import { showToast } from "../../../../utils/toast";
import { stepOneSchema } from "../../../../infrastructure/validation/signupSchemas";
import { z } from "zod";

import styles from "../../../../styles/signup.module.css";

const SignupStep1: FC = () => {
  const navigate = useNavigate();
  const { colors, isDark } = useThemeStore();
  const { setAuth } = useAuthStore();
  const isServerOffline = useErrorStore((state) => state.isServerOffline);
  const {
    companyId,
    setCompanyId,
    stepOneData,
    setStepOneData,
    lastSavedStepOneData,
    setLastSavedStepOneData,
    setSignupOnboardingStep,
    setSignupOnboardingDone,
    clearStepOneData,
  } = useSignupStore();

  const [showPassword, setShowPassword] = useState(false);

  const { mutate: stepOneMutate, isPending: isStepOnePending } = useMutation({
    mutationFn: registerCompanyInfo,
    onSuccess: (res) => {
      if (res && res.success && res.data) {
        const newCompanyId = res.data._id;
        const authToken = (res as any).token || res.data?.token;
        const refreshToken = (res as any).refreshToken || (res.data as any)?.refreshToken;
        if (authToken) {
          localStorage.setItem("authToken", authToken);
        }
        if (refreshToken) {
          localStorage.setItem("refreshToken", refreshToken);
        }
        setCompanyId(newCompanyId);
        setSignupOnboardingStep(1);
        setSignupOnboardingDone(false);

        // Authenticate company in SoftTech AI session:
        setAuth({
          id: newCompanyId,
          name: res.data.companyName || stepOneData.companyName,
          mcpSlug: res.data.mcpSlug,
          email: res.data.email || stepOneData.adminEmail,
          role: (res.data as any).role || "company",
          isSignupOnboardingDone: false,
          signupOnboardingStep: 1,
          onboardingStep: 1,
          apis: res.data.apis || [],
        });

        clearStepOneData();
        showToast("Account created successfully!", "success");
        navigate({ to: "/signup/success" });
      } else {
        showToast(res?.message || "Failed to create company account.", "error");
      }
    },
    onError: (err: any) => {
      showToast(err.message || "An error occurred during Signup.", "error");
    },
  });

  const signupForm = useForm({
    defaultValues: {
      companyName: stepOneData.companyName || "",
      adminEmail: stepOneData.adminEmail || "",
      password: stepOneData.password || "",
      mcpSlug: stepOneData.subdomain || "",
      targetPlatform: stepOneData.targetPlatform || "web",
    },
    onSubmit: async ({ value }) => {
      const parsed = stepOneSchema.safeParse(value);
      if (!parsed.success) {
        showToast("Please correct the errors in the form.", "error");
        return;
      }

      const isUnchanged =
        Boolean(companyId) &&
        Boolean(lastSavedStepOneData) &&
        lastSavedStepOneData?.companyName === value.companyName &&
        lastSavedStepOneData?.adminEmail === value.adminEmail &&
        lastSavedStepOneData?.password === value.password &&
        lastSavedStepOneData?.subdomain === value.mcpSlug &&
        lastSavedStepOneData?.targetPlatform === value.targetPlatform;

      if (isUnchanged) {
        navigate({ to: "/signup/success" });
        return;
      }

      stepOneMutate({
        companyName: value.companyName,
        email: value.adminEmail,
        password: value.password,
        mcpSlug: value.mcpSlug,
      });
    },
  });

  const handleStepOneSubmit = () => {
    signupForm.handleSubmit();
  };

  return (
    <motion.div
      key="step1"
      initial={{ opacity: 0, x: -15 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 15 }}
      className="w-full mx-auto lg:mx-0 py-4"
    >
      {/* Header section */}
      <div className="mb-7">
        <h2 className={`text-3xl font-extrabold tracking-tight mb-2 ${styles.signupTitle}`}>
          Create new account<span className="text-blue-600">.</span>
        </h2>
        <p className={`text-sm font-normal ${styles.signupSubtitle}`}>
          Already a Member?{" "}
          <button
            type="button"
            onClick={() => navigate({ to: "/login" })}
            className="font-semibold text-blue-600 hover:text-blue-700 hover:underline cursor-pointer transition-colors"
          >
            Log In
          </button>
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleStepOneSubmit();
        }}
        className="space-y-4"
      >
        {/* Legal Company Name */}
        <div className="flex-1 min-w-0 flex flex-col gap-1.5">
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="signup-company-name"
              className={`text-[11px] font-bold uppercase tracking-wider ${styles.fieldLabel}`}
            >
              Legal Company Name
            </label>
            <signupForm.Field
              name="companyName"
              validators={{
                onChange: ({ value }) => {
                  const res = z
                    .string()
                    .min(2, "Company Name must be at least 2 characters")
                    .safeParse(value);
                  return res.success ? undefined : res.error.issues[0].message;
                },
              }}
              children={(field) => (
                <div className="relative">
                  <span className="absolute left-4 top-3.5 flex items-center pointer-events-none text-slate-400">
                    <BuildingIcon size={18} color={colors.IconColor} />
                  </span>
                  <input
                    id="signup-company-name"
                    name="companyName"
                    type="text"
                    autoComplete="organization"
                    placeholder="e.g. Nexus Corp"
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => {
                      const name = e.target.value;
                      field.handleChange(name);
                      setStepOneData({ companyName: name });
                    }}
                    className={`block w-full pl-11 pr-4 py-3 rounded-xl outline-none transition-all text-sm border ${styles.inputfield}`}
                  />
                  {field.state.meta.errors?.length > 0 && (
                    <span className={`text-[11px] mt-1.5 block font-semibold ${styles.fieldError}`}>
                      {field.state.meta.errors.join(", ")}
                    </span>
                  )}
                </div>
              )}
            />
          </div>

          {/* Admin Email */}
          <div className="flex-1 min-w-0 flex flex-col gap-1.5">
            <label
              htmlFor="signup-admin-email"
              className={`text-[11px] font-bold uppercase tracking-wider ${styles.fieldLabel}`}
            >
              Admin Email
            </label>
            <signupForm.Field
              name="adminEmail"
              validators={{
                onChange: ({ value }) => {
                  const res = z
                    .string()
                    .min(1, "Email is required")
                    .email("Invalid email address")
                    .safeParse(value);
                  return res.success ? undefined : res.error.issues[0].message;
                },
              }}
              children={(field) => (
                <div className="relative">
                  <span className="absolute left-4 top-3.5 flex items-center pointer-events-none text-slate-400">
                    <EmailIcon size={18} color={colors.IconColor} />
                  </span>
                  <input
                    id="signup-admin-email"
                    name="adminEmail"
                    type="email"
                    autoComplete="email"
                    placeholder="you@company.com"
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => {
                      field.handleChange(e.target.value);
                      setStepOneData({ adminEmail: e.target.value });
                    }}
                    className={`block w-full pl-11 pr-4 py-3 rounded-xl outline-none transition-all text-sm border ${styles.inputfield}`}
                  />
                  {field.state.meta.errors?.length > 0 && (
                    <span className={`text-[11px] mt-1.5 block font-semibold ${styles.fieldError}`}>
                      {field.state.meta.errors.join(", ")}
                    </span>
                  )}
                </div>
              )}
            />
          </div>
        </div>

        {/* Password */}
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="signup-password"
            className={`text-[11px] font-bold uppercase tracking-wider ${styles.fieldLabel}`}
          >
            Password
          </label>
          <signupForm.Field
            name="password"
            validators={{
              onChange: ({ value }) => {
                const res = z
                  .string()
                  .min(6, "Password must be at least 6 characters")
                  .safeParse(value);
                return res.success ? undefined : res.error.issues[0].message;
              },
            }}
            children={(field) => (
              <div className="relative">
                <span className="absolute left-4 top-3.5 flex items-center pointer-events-none text-slate-400">
                  <LockIcon size={18} color={colors.IconColor} />
                </span>
                <input
                  id="signup-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="••••••••"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => {
                    field.handleChange(e.target.value);
                    setStepOneData({ password: e.target.value });
                  }}
                  className={`block w-full pl-11 pr-4 py-3 rounded-xl outline-none transition-all text-sm border ${styles.inputfield}`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className={styles.signupPasswordToggle}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                >
                  {showPassword ? (
                    <EyeOffIcon size={18} color={colors.IconColor} />
                  ) : (
                    <EyeIcon size={18} color={colors.IconColor} />
                  )}
                </button>
                {field.state.meta.errors?.length > 0 && (
                  <span className={`text-[11px] mt-1.5 block font-semibold ${styles.fieldError}`}>
                    {field.state.meta.errors.join(", ")}
                  </span>
                )}
              </div>
            )}
          />
        </div>

        {/* Workspace Subdomain */}
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor="signup-mcp-slug"
            className={`text-[11px] font-bold uppercase tracking-wider ${styles.fieldLabel}`}
          >
            Workspace Subdomain
          </label>
          <signupForm.Field
            name="mcpSlug"
            validators={{
              onChange: ({ value }) => {
                const res = z
                  .string()
                  .min(2, "Subdomain must be at least 2 characters")
                  .regex(
                    /^[a-zA-Z0-9-]+$/,
                    "Only letters, numbers, and hyphens",
                  )
                  .safeParse(value);
                return res.success ? undefined : res.error.issues[0].message;
              },
            }}
            children={(field) => (
              <div>
                <div className={`flex rounded-xl overflow-hidden transition-all ${styles.subdomainInputGroup}`}>
                  <div className="relative flex-1">
                    <span className="absolute left-4 top-3.5 flex items-center pointer-events-none text-slate-400">
                      <GlobeIcon size={18} color={colors.IconColor} />
                    </span>
                    <input
                      id="signup-mcp-slug"
                      name="mcpSlug"
                      type="text"
                      autoComplete="off"
                      aria-describedby="signup-mcp-slug-suffix"
                      placeholder="nexus"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => {
                        const val = e.target.value
                          .toLowerCase()
                          .replace(/[^a-z0-9-]/g, "");
                        field.handleChange(val);
                        setStepOneData({ subdomain: val });
                      }}
                      className={`block w-full pl-11 pr-4 py-3 outline-none transition-all text-sm border ${styles.inputfield}`}
                    />
                  </div>
                  <div
                    id="signup-mcp-slug-suffix"
                    className={`px-4 py-3 border-l border-slate-200 dark:border-slate-700/80 text-slate-500 dark:text-slate-400 text-sm font-semibold whitespace-nowrap flex items-center select-none `}
                  >
                    .softtech.ai
                  </div>
                </div>
                {field.state.meta.errors?.length > 0 && (
                  <span className={`text-[11px] mt-1.5 block font-semibold ${styles.fieldError}`}>
                    {field.state.meta.errors.join(", ")}
                  </span>
                )}
              </div>
            )}
          />
        </div>

        {/* Target Platform */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 min-w-0 flex flex-col gap-1.5">
            <label
              htmlFor="signup-target-platform"
              className={`text-[11px] font-bold uppercase tracking-wider ${styles.fieldLabel}`}
            >
              Target Platform
            </label>
            <signupForm.Field
              name="targetPlatform"
              children={(field) => (
                <div className="relative">
                  <span className="absolute left-3.5 top-3.5 flex items-center pointer-events-none text-slate-400">
                    <DevicesIcon size={18} color={colors.IconColor} />
                  </span>
                  <select
                    id="signup-target-platform"
                    name="targetPlatform"
                    value={stepOneData.targetPlatform || "web"}
                    onChange={(e) => {
                      const val = e.target.value as any;
                      field.handleChange(val);
                      setStepOneData({ targetPlatform: val });
                    }}
                    className={`block w-full pl-11 pr-4 py-3 rounded-xl outline-none transition-all text-sm border ${styles.selectfield}`}
                  >
                    <option value="web" className={styles.selectOption}>
                      Web App
                    </option>
                    <option value="mobile" className={styles.selectOption}>
                      Mobile App
                    </option>
                    <option value="both" className={styles.selectOption}>
                      Both (Web & Mobile)
                    </option>
                  </select>
                </div>
              )}
            />
          </div>
        </div>

        {/* Continue Button */}
        <button
          type="submit"
          disabled={isStepOnePending || isServerOffline}
          className={`w-full mt-7 py-3.5 text-white rounded-xl text-sm font-bold shadow-md hover:shadow-lg transition-all flex justify-center items-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${styles.primarySubmitBtn}`}
        >
          {isStepOnePending ? (
            <span>Creating Account...</span>
          ) : (
            <span>Create Account</span>
          )}
        </button>
      </form>
    </motion.div>
  );
};

export default SignupStep1;
