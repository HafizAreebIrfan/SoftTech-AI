import React, { FC, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useThemeStore, useForgotPasswordStore } from "../../../../hooks";
import { requestPasswordResetOtp } from "../../../../adapters/api/authApi";
import { useErrorStore } from "../../../../infrastructure/store/errorStore";
import { LeftArrowIcon, LockIcon } from "../../../../assets/icons";
import { showToast } from "../../../../utils/toast";
import { emailSchema } from "../../../../infrastructure/validation/forgotPasswordSchemas";
import styles from "../../../../styles/forgotpassword.module.css";

const ForgotPasswordStep1: FC = () => {
  const navigate = useNavigate();
  const isServerOffline = useErrorStore((state) => state.isServerOffline);
  const { colors } = useThemeStore();
  const { email, setEmail, setOtpVerified } = useForgotPasswordStore();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { mutate: sendOtp, isPending } = useMutation({
    mutationFn: requestPasswordResetOtp,
    onSuccess: (res) => {
      setOtpVerified(false);
      showToast(
        res.message || "Verification code sent to your email.",
        "success",
      );
      navigate({ to: "/forgot-password/step2" });
    },
    onError: (err: any) => {
      const msg =
        err?.message || "Failed to send verification code. Try again.";
      setErrorMsg(msg);
      showToast(msg, "error");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      const msg =
        parsed.error.issues[0]?.message ||
        "Please enter a valid email address.";
      setErrorMsg(msg);
      showToast(msg, "error");
      return;
    }
    setErrorMsg(null);
    sendOtp(email);
  };

  return (
    <div className="flex flex-col items-center text-center">
      {/* Icon Box */}
      <div className={styles.stepIconBox}>
        <LockIcon size={22} color="currentColor" />
      </div>

      <h1 className={styles.stepTitle}>
        Forgot password?
      </h1>
      <p className={styles.stepSubtitle}>
        No worries, we'll send you reset instructions.
      </p>

      <form onSubmit={handleSubmit} className="w-full space-y-5 text-left">
        <div>
          <label
            htmlFor="forgot-email"
            className={styles.fieldLabel}
          >
            Email
          </label>
          <input
            id="forgot-email"
            type="email"
            placeholder="Enter your email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            autoComplete="email"
            inputMode="email"
            aria-invalid={Boolean(errorMsg) || undefined}
            aria-describedby={errorMsg ? "forgot-email-error" : undefined}
            className={`${styles.authInput} ${errorMsg ? styles.authInputError : ""}`}
          />
          {errorMsg && (
            <span id="forgot-email-error" role="alert" className={styles.fieldError}>
              {errorMsg}
            </span>
          )}
        </div>

        <button
          type="submit"
          disabled={isPending || isServerOffline}
          className={`cursor-pointer w-full flex justify-center items-center py-3.5 px-4 rounded-xl text-base font-semibold transition-all duration-200 shadow-sm ${styles.primaryActionBtn} ${
            isPending || isServerOffline
              ? "opacity-70 cursor-not-allowed"
              : "hover:shadow-md"
          }`}
        >
          {isPending ? "Sending..." : "Reset password"}
        </button>
      </form>

      <button
        type="button"
        onClick={() => navigate({ to: "/login" })}
        className={styles.backToLoginButton}
      >
        <LeftArrowIcon size={16} color={colors.IconColor} /> Back to log in
      </button>
    </div>
  );
};

export default ForgotPasswordStep1;
