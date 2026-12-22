import React, { FC, useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useForgotPasswordStore } from "../../../../hooks";
import {
  requestPasswordResetOtp,
  verifyPasswordResetOtp,
} from "../../../../adapters/api/authApi";
import { EmailIcon, LeftArrowIcon } from "../../../../assets/icons";
import { useErrorStore } from "../../../../infrastructure/store/errorStore";
import { showToast } from "../../../../utils/toast";
import { otpSchema } from "../../../../infrastructure/validation/forgotPasswordSchemas";
import OtpInputGroup from "./components/OtpInputGroup";
import styles from "../../../../styles/forgotpassword.module.css";

const RESEND_COOLDOWN = 30;

const ForgotPasswordStep2: FC = () => {
  const navigate = useNavigate();
  const { email, otp, setOtp, isOtpVerified, setOtpVerified } =
    useForgotPasswordStore();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const isServerOffline = useErrorStore((state) => state.isServerOffline);

  useEffect(() => {
    if (!email) {
      navigate({ to: "/forgot-password/step1" });
    }
  }, [email, navigate]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const { mutate: verifyOtp, isPending: isVerifying } = useMutation({
    mutationFn: (code: string) => verifyPasswordResetOtp(email, code),
    onSuccess: (res) => {
      if (res.success) {
        setErrorMsg(null);
        setOtpVerified(true);
        showToast("Code verified successfully!", "success");
        navigate({ to: "/forgot-password/step3" });
      } else {
        setOtpVerified(false);
        setErrorMsg(res.message || "Invalid verification code.");
      }
    },
    onError: (err: any) => {
      setOtpVerified(false);
      setErrorMsg(err?.message || "Invalid code, please try again.");
    },
  });

  const { mutate: resendOtp, isPending: isResending } = useMutation({
    mutationFn: () => requestPasswordResetOtp(email),
    onSuccess: (res) => {
      setOtp("");
      setOtpVerified(false);
      setErrorMsg(null);
      setCooldown(RESEND_COOLDOWN);
      showToast(res.message || "New verification code sent.", "success");
    },
    onError: (err: any) => {
      showToast(err?.message || "Failed to resend code. Try again.", "error");
    },
  });

  const handleOtpChange = (value: string) => {
    setOtp(value);
    if (errorMsg) setErrorMsg(null);
    if (otpSchema.safeParse(value).success) {
      verifyOtp(value);
    } else {
      setOtpVerified(false);
    }
  };

  const handleContinue = () => {
    if (!otp || otp.length !== 6) {
      setErrorMsg("Please enter the complete 6-digit code.");
      return;
    }
    if (!isOtpVerified) {
      verifyOtp(otp);
      return;
    }
    navigate({ to: "/forgot-password/step3" });
  };

  return (
    <div className="flex flex-col items-center text-center">
      {/* Icon Box */}
      <div className={styles.stepIconBox}>
        <EmailIcon size={24} color="currentColor" />
      </div>

      <h1 className={styles.stepTitle}>
        Password reset
      </h1>
      <p className={styles.stepSubtitleCompact}>
        We sent a 6-digit code to{" "}
        <span className={styles.strongText}>
          {email || "your email"}
        </span>
      </p>

      <div className="w-full">
        <OtpInputGroup
          length={6}
          value={otp}
          onChange={handleOtpChange}
          hasError={!!errorMsg}
        />

        {errorMsg && (
          <span
            id="forgot-otp-error"
            role="alert"
            className={styles.fieldError}
          >
            {errorMsg}
          </span>
        )}

        <button
          type="button"
          onClick={handleContinue}
          disabled={otp.length !== 6 || isVerifying || isServerOffline}
          className={`w-full flex justify-center items-center py-3.5 px-4 rounded-xl text-base font-semibold transition-all duration-200 shadow-sm ${styles.primaryActionBtn} ${
            otp.length !== 6 || isVerifying || isServerOffline
              ? "opacity-70 cursor-not-allowed"
              : ""
          }`}
        >
          {isVerifying ? "Verifying..." : "Continue"}
        </button>

        <div className="text-center mt-6 text-sm">
          <span className={styles.mutedText}>
            Didn't receive the email?{" "}
          </span>
          <button
            type="button"
            onClick={() => resendOtp()}
            disabled={isResending || cooldown > 0 || isServerOffline}
            className={`${styles.resendButton} ${
              isResending || cooldown > 0 || isServerOffline ? styles.buttonDisabled : ""
            }`}
          >
            {cooldown > 0
              ? `Resend in ${cooldown}s`
              : isResending
                ? "Sending..."
                : "Click to resend"}
          </button>
        </div>
      </div>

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

export default ForgotPasswordStep2;
