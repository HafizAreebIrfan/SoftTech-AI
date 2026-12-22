import React, { FC, useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useForgotPasswordStore } from "../../../../hooks";
import { resetPassword } from "../../../../adapters/api/authApi";
import { useErrorStore } from "../../../../infrastructure/store/errorStore";
import {
  EyeIcon,
  EyeOffIcon,
  KeyIcon,
  LeftArrowIcon,
} from "../../../../assets/icons";
import { showToast } from "../../../../utils/toast";
import { newPasswordSchema } from "../../../../infrastructure/validation/forgotPasswordSchemas";
import styles from "../../../../styles/forgotpassword.module.css";

const ForgotPasswordStep3: FC = () => {
  const navigate = useNavigate();
  const isServerOffline = useErrorStore((state) => state.isServerOffline);
  const { email, otp, isOtpVerified, clearForgotPassword } =
    useForgotPasswordStore();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [passwords, setPasswords] = useState({
    newPassword: "",
    confirmPassword: "",
  });
  const [errors, setErrors] = useState<{
    newPassword?: string;
    confirmPassword?: string;
  }>({});

  useEffect(() => {
    if (!email || !isOtpVerified) {
      navigate({ to: "/forgot-password/step1" });
    }
  }, [email, isOtpVerified, navigate]);

  const { mutate: updatePassword, isPending } = useMutation({
    mutationFn: resetPassword,
    onSuccess: (res) => {
      showToast(res.message || "Password updated successfully!", "success");
      clearForgotPassword();
      navigate({ to: "/login" });
    },
    onError: (err: any) => {
      showToast(
        err?.message || "Failed to update password. Please try again.",
        "error",
      );
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = newPasswordSchema.safeParse(passwords);
    if (!result.success) {
      const fieldErrors: { newPassword?: string; confirmPassword?: string } =
        {};
      result.error.issues.forEach((issue) => {
        const fieldName = issue.path[0] as "newPassword" | "confirmPassword";
        if (fieldName && !fieldErrors[fieldName]) {
          fieldErrors[fieldName] = issue.message;
        }
      });
      setErrors(fieldErrors);
      showToast(
        result.error.issues[0]?.message || "Please fix the password errors.",
        "error",
      );
      return;
    }
    setErrors({});
    updatePassword({ email, otp, newPassword: passwords.newPassword });
  };

  return (
    <div className="flex flex-col items-center text-center">
      {/* Icon Box */}
      <div className={styles.stepIconBox}>
        <KeyIcon size={22} color="currentColor" />
      </div>

      <h1 className={styles.stepTitle}>
        Set new password
      </h1>
      <p className={styles.stepSubtitle}>
        Must be at least 8 characters.
      </p>

      <form onSubmit={handleSubmit} className="w-full space-y-5 text-left">
        <div>
          <label
            htmlFor="new-password"
            className={styles.fieldLabel}
          >
            Password
          </label>
          <div className="relative">
            <input
              id="new-password"
              type={showPassword ? "text" : "password"}
              placeholder="••••••••"
              value={passwords.newPassword}
              onChange={(e) => {
                setPasswords({ ...passwords, newPassword: e.target.value });
                if (errors.newPassword) {
                  setErrors((prev) => ({ ...prev, newPassword: undefined }));
                }
              }}
              autoComplete="new-password"
              aria-invalid={Boolean(errors.newPassword) || undefined}
              aria-describedby={
                errors.newPassword ? "new-password-error" : undefined
              }
              className={`${styles.authInput} ${errors.newPassword ? styles.authInputError : ""}`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className={styles.passwordRevealButton}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
            >
              {showPassword ? (
                <EyeIcon size={18} color="currentColor" />
              ) : (
                <EyeOffIcon size={18} color="currentColor" />
              )}
            </button>
          </div>
          {errors.newPassword && (
            <span
              id="new-password-error"
              role="alert"
              className={styles.fieldError}
            >
              {errors.newPassword}
            </span>
          )}
        </div>

        <div>
          <label
            htmlFor="confirm-password"
            className={styles.fieldLabel}
          >
            Confirm password
          </label>
          <div className="relative">
            <input
              id="confirm-password"
              type={showConfirm ? "text" : "password"}
              placeholder="••••••••"
              value={passwords.confirmPassword}
              onChange={(e) => {
                setPasswords({ ...passwords, confirmPassword: e.target.value });
                if (errors.confirmPassword) {
                  setErrors((prev) => ({
                    ...prev,
                    confirmPassword: undefined,
                  }));
                }
              }}
              autoComplete="new-password"
              aria-invalid={Boolean(errors.confirmPassword) || undefined}
              aria-describedby={
                errors.confirmPassword ? "confirm-password-error" : undefined
              }
              className={`${styles.authInput} ${errors.confirmPassword ? styles.authInputError : ""}`}
            />
            <button
              type="button"
              onClick={() => setShowConfirm((v) => !v)}
              className={styles.passwordRevealButton}
              aria-label={showConfirm ? "Hide password" : "Show password"}
              aria-pressed={showConfirm}
            >
              {showConfirm ? (
                <EyeIcon size={18} color="currentColor" />
              ) : (
                <EyeOffIcon size={18} color="currentColor" />
              )}
            </button>
          </div>
          {errors.confirmPassword && (
            <span
              id="confirm-password-error"
              role="alert"
              className={styles.fieldError}
            >
              {errors.confirmPassword}
            </span>
          )}
        </div>

        <button
          type="submit"
          disabled={isPending || isServerOffline}
          className={`w-full flex justify-center items-center py-3.5 px-4 rounded-xl text-base font-semibold transition-all duration-200 shadow-sm mt-2 ${styles.primaryActionBtn} ${
            isPending || isServerOffline ? "opacity-70 cursor-not-allowed" : ""
          }`}
        >
          {isPending ? "Resetting..." : "Reset password"}
        </button>
      </form>

      <button
        type="button"
        onClick={() => navigate({ to: "/login" })}
        className={styles.backToLoginButton}
      >
        <LeftArrowIcon size={16} /> Back to log in
      </button>
    </div>
  );
};

export default ForgotPasswordStep3;
