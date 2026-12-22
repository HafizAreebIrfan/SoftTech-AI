import { FC, useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { login } from "../../../../adapters/api/authApi";
import { useErrorStore } from "../../../../infrastructure/store/errorStore";
import { isDashboardOnboardingDone } from "../Signup/Onboarding/onboardingStep";
import {
  EmailIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  MoonIcon,
  SpinnerIcon,
  SunIcon,
  AlertCircleIcon,
  BoltIcon,
} from "../../../../assets/icons";
import {
  useThemeStore,
  useAuthStore,
  useLoginStore,
  useSignupStore,
} from "../../../../hooks";
import { Link, useNavigate } from "@tanstack/react-router";
import { AnimatePresence, motion } from "motion/react";
import { useForm } from "@tanstack/react-form";
import { showToast } from "../../../../utils/toast";
import { z } from "zod";
import styles from "../../../../styles/login.module.css";
import { AuthBanner } from "../../../components/auth/AuthBanner";

const loginSchema = z.object({
  email: z.string().min(1, "Email is required").email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

const Login: FC = () => {
  const isServerOffline = useErrorStore((state) => state.isServerOffline);
  const { colors, isDark, toggleTheme } = useThemeStore();
  const { setAuth } = useAuthStore();
  const { email, password, showPassword, togglepasswordvis } = useLoginStore();
  const navigate = useNavigate();

  // Shown when the user was force-logged-out by an expired session
  // (httpClient adds `?session=expired` to the redirect).
  const [sessionExpired, setSessionExpired] = useState(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("session") === "expired") {
      setSessionExpired(true);
      // Strip the marker so refreshing / navigating doesn't re-show it.
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  const {
    mutate: loginMutate,
    isPending,
    error: loginError,
  } = useMutation({
    mutationFn: login,
    onSuccess: (data) => {
      const rawUser = data?.user || data;
      const user = {
        id: data?._id || rawUser?._id || rawUser?.id || "",
        name: rawUser?.companyName || rawUser?.name || "",
        email: rawUser?.email || "",
        role: data?.role || rawUser?.role || "company",
        isSignupOnboardingDone: Boolean(rawUser?.isSignupOnboardingDone),
        signupOnboardingStep:
          typeof rawUser?.signupOnboardingStep === "number"
            ? rawUser.signupOnboardingStep
            : 1,
        onboardingStep:
          typeof rawUser?.onboardingStep === "number"
            ? rawUser.onboardingStep
            : 1,
        dashboardOnboardingStep:
          typeof rawUser?.dashboardOnboardingStep === "number"
            ? Math.min(rawUser.dashboardOnboardingStep, 3)
            : 1,
        isDashboardOnboardingDone: Boolean(rawUser?.isDashboardOnboardingDone),
        status: rawUser?.status || "",
        apis: rawUser?.apis || [],
        uiPreference: rawUser?.uiPreference,
      };

      if (data?.token) {
        localStorage.setItem("authToken", data.token);
      }
      if (data?.refreshToken) {
        localStorage.setItem("refreshToken", data.refreshToken);
      }
      setAuth(user);

      // Synchronize signup store with user's company and onboarding status.
      // syncFromUser also rehydrates companyId + registered APIs from the DB
      // whenever localStorage failed to load or was cleared, so the signup
      // onboarding wizard is never empty for a company that already
      // registered its APIs.
      const signupStore = useSignupStore.getState();
      signupStore.syncFromUser?.(rawUser);

      showToast("Logged in successfully!", "success");

      // 1. Admin redirect
      if (user.role === "admin") {
        navigate({ to: "/admin-dashboard", replace: true });
        return;
      }

      // 2. Signup onboarding (First flow) not finished:
      // Redirect to onboarding step with no way back to dashboard
      if (!user.isSignupOnboardingDone) {
        const step = user.signupOnboardingStep || 1;
        const targetRoute =
          step === 2 ? "/signup/onboarding-step2" : "/signup/onboarding-step1";
        navigate({
          to: targetRoute,
          replace: true,
        });
        return;
      }

      // 3. Second flow of onboarding not finished:
      // Redirect to onboarding dashboard instead of public dashboard
      const isOnboardingDashboardFinished = isDashboardOnboardingDone(user);
      if (!isOnboardingDashboardFinished) {
        navigate({
          to: "/onboarding_dashboard",
          replace: true,
        });
        return;
      }

      // 4. Fully finished: navigate to public dashboard
      navigate({
        to: "/company-dashboard",
        replace: true,
      });
    },
    onError: (err: any) => {
      showToast(
        err.message || "Failed to log in. Please check your credentials.",
        "error",
      );
    },
  });

  const loginForm = useForm({
    defaultValues: {
      email: email || "",
      password: password || "",
    },
    onSubmit: async ({ value }) => {
      const parsed = loginSchema.safeParse(value);
      if (!parsed.success) {
        showToast("Please enter a valid email and password.", "error");
        return;
      }
      loginMutate({
        email: value.email,
        password: value.password,
      });
    },
  });

  const handleLoginSubmit = () => {
    loginForm.handleSubmit();
  };

  return (
    <div
      className={styles.loginContainer}
    >
      {/* LEFT COLUMN: FORM */}
      <div className={styles.formColumn}>
        {/* Header / Logo */}
        <header className="flex w-full max-w-md mx-auto flex flex-row justify-between item-center">
          <button
            type="button"
            className={`flex items-center gap-2 cursor-pointer group ${styles.brandButton}`}
            onClick={() => navigate({ to: "/" })}
            aria-label="Go to SoftTech AI home"
          >
            <span className={styles.brandMark} aria-hidden="true"><BoltIcon size={21} /></span>
            <span
              className={`text-xl font-bold tracking-tight transition-transform group-hover:scale-105 ${styles.brandText}`}
            >
              SoftTech AI
            </span>
          </button>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            className={styles.themeToggle}
            aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
            aria-pressed={isDark}
          >
            {isDark ? (
              <SunIcon size={18} color={colors.HeaderIconColor} />
            ) : (
              <MoonIcon size={18} color={colors.HeaderIconColor} />
            )}
          </button>
        </header>

        {/* Main Form Container */}
        <div className="w-full max-w-md mx-auto flex-grow flex flex-col justify-center">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5 }}
          >
            <div className="mb-8">
              {sessionExpired && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`mb-4 p-3 rounded-lg text-sm font-medium flex items-center gap-2 ${styles.sessionNotice}`}
                  role="status"
                >
                  <AlertCircleIcon size={18} color={colors.WarningText} />
                  <span>
                    Your session has expired. Please log in again — your
                    onboarding progress is saved locally and will be there after
                    login.
                  </span>
                </motion.div>
              )}
              <h1
                className={`text-4xl font-bold mb-3 tracking-tight ${styles.loginTitle}`}
              >
                Log in to your Account
              </h1>
              <p className={`text-base ${styles.loginSubtitle}`}>
                Welcome back!
              </p>
            </div>

            {/* Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleLoginSubmit();
              }}
              className="space-y-5"
            >
              {}
              <div className={styles.fieldGroup}>
                <label htmlFor="login-email" className={styles.fieldLabel}>
                  Email address
                </label>
                <loginForm.Field
                  name="email"
                  validators={{
                    onChange: ({ value }: any) => {
                      const res = z
                        .string()
                        .min(1, "Email is required")
                        .email("Invalid email address")
                        .safeParse(value);
                      return res.success
                        ? undefined
                        : res.error.issues[0].message;
                    },
                  }}
                  children={(field: any) => {
                    const hasError = field.state.meta.errors?.length > 0;
                    return (
                      <div>
                        <div className={`group ${styles.fieldControl}`}>
                          <span className="absolute left-4 top-3.5 flex items-center pointer-events-none transition-colors group-focus-within:text-blue-500">
                            <EmailIcon color={colors.IconColor} size={20} />
                          </span>
                          <input
                            id="login-email"
                            name="email"
                            type="email"
                            autoComplete="email"
                            inputMode="email"
                            placeholder="you@company.com"
                            value={field.state.value}
                            onBlur={field.handleBlur}
                            onChange={(e) => field.handleChange(e.target.value)}
                            aria-invalid={hasError || undefined}
                            aria-describedby={hasError ? "login-email-error" : undefined}
                            className={`block w-full pl-12 pr-4 py-3.5 rounded-xl transition-all text-base ${hasError ? styles.inputError : ""} ${styles.logininput}`}
                          />
                        </div>
                        {hasError && (
                          <motion.span
                            id="login-email-error"
                            role="alert"
                            initial={{ opacity: 0, y: -5 }}
                            animate={{ opacity: 1, y: 0 }}
                            className={styles.formError}
                          >
                            {field.state.meta.errors.join(", ")}
                          </motion.span>
                        )}
                      </div>
                    );
                  }}
                />
              </div>

              {}
              <div className={styles.fieldGroup}>
                <label htmlFor="login-password" className={styles.fieldLabel}>
                  Password
                </label>
                <loginForm.Field
                  name="password"
                  validators={{
                    onChange: ({ value }: any) => {
                      const res = z
                        .string()
                        .min(6, "Password must be at least 6 characters")
                        .safeParse(value);
                      return res.success
                        ? undefined
                        : res.error.issues[0].message;
                    },
                  }}
                  children={(field: any) => {
                    const hasError = field.state.meta.errors?.length > 0;
                    return (
                      <div>
                        <div className={`group ${styles.fieldControl}`}>
                          <span className="absolute left-4 top-3.5 flex items-center pointer-events-none transition-colors group-focus-within:text-blue-500">
                            <LockIcon color={colors.IconColor} size={20} />
                          </span>
                          <input
                            id="login-password"
                            name="password"
                            placeholder="Enter your password"
                            value={field.state.value}
                            onBlur={field.handleBlur}
                            type={showPassword ? "text" : "password"}
                            autoComplete="current-password"
                            onChange={(e) => field.handleChange(e.target.value)}
                            aria-invalid={hasError || undefined}
                            aria-describedby={hasError ? "login-password-error" : undefined}
                            className={`block w-full pl-12 pr-12 py-3.5 rounded-xl transition-all text-base ${hasError ? styles.inputError : ""} ${styles.logininput}`}
                          />
                          <button
                            type="button"
                            onClick={() => togglepasswordvis(showPassword)}
                            className={styles.passwordToggle}
                            aria-label={
                              showPassword ? "Hide password" : "Show password"
                            }
                            aria-pressed={showPassword}
                          >
                            {showPassword ? (
                              <EyeIcon size={20} color="currentColor" />
                            ) : (
                              <EyeOffIcon size={20} color="currentColor" />
                            )}
                          </button>
                        </div>
                        {hasError && (
                          <motion.span
                            id="login-password-error"
                            role="alert"
                            initial={{ opacity: 0, y: -5 }}
                            animate={{ opacity: 1, y: 0 }}
                            className={styles.formError}
                          >
                            {field.state.meta.errors.join(", ")}
                          </motion.span>
                        )}
                      </div>
                    );
                  }}
                />
              </div>

              {/* Remember Me & Forgot Password */}
              <div className="flex items-center justify-between mt-4">
                <div className="flex items-center"> </div>
                <div className="text-sm">
                  <a
                    href="/forgot-password"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate({ to: "/forgot-password" });
                    }}
                    className={styles.link}
                  >
                    Forgot Password?
                  </a>
                </div>
              </div>

              {/* Error Message */}
              <AnimatePresence>
                {loginError && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div
                      className={`p-3 mt-2 rounded-lg text-sm font-medium flex items-center gap-2 ${styles.errorNotice}`}
                      role="alert"
                    >
                      <AlertCircleIcon
                        size={20}
                        color={colors.ErrorBadgeText}
                      />
                      {(loginError as any).message ||
                        "Invalid credentials. Please verify your details."}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isPending || isServerOffline}
                className={`cursor-pointer w-full flex justify-center py-3.5 px-4 border border-transparent rounded-xl shadow-sm text-base font-bold transition-all duration-300 transform ${isPending || isServerOffline ? "opacity-70 cursor-not-allowed" : "hover:-translate-y-0.5 hover:shadow-lg"} ${styles.submitBtn}`}
              >
                {isPending ? (
                  <span className="flex items-center gap-2">
                    <SpinnerIcon size={12} color="currentColor" />
                    Authenticating...
                  </span>
                ) : (
                  "Log in"
                )}
              </button>
            </form>

            {/* Sign Up Link */}
            <p className={`mt-8 text-center text-sm ${styles.mutedText}`}>
              Don't have an account?{" "}
              <Link
                to="/signup"
                className="cursor-pointer font-semibold text-blue-600 hover:text-blue-500 transition-colors"
              >
                Create an account
              </Link>
            </p>
          </motion.div>
        </div>

        {/* Footer */}
        <div className={`text-xs flex justify-center text-center lg:text-left mt-8 ${styles.footerText}`}>
          &copy; {new Date().getFullYear()} SoftTech AI. All rights reserved.
        </div>
      </div>

      <AuthBanner variant="login" />
    </div>
  );
};

export default Login;
