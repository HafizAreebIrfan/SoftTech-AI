import React, { FC, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  AlertCircleIcon,
  SpinnerIcon,
  XMarkIcon,
} from "../../../assets/icons";
import styles from "../../../styles/signup.module.css";

interface ExitOnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  isSaving?: boolean;
}

export const ExitOnboardingModal: FC<ExitOnboardingModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  isSaving = false,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const initialFocusRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const isSavingRef = useRef(isSaving);

  useEffect(() => {
    isSavingRef.current = isSaving;
  }, [isSaving]);

  useEffect(() => {
    if (!isOpen) return;

    returnFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusFrame = window.requestAnimationFrame(() => {
      initialFocusRef.current?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isSavingRef.current) {
        event.preventDefault();
        onClose();
        return;
      }

      if (event.key !== "Tab" || !dialogRef.current) return;

      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", handleKeyDown);
      document.body.style.overflow = previousOverflow;
      returnFocusRef.current?.focus();
    };
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className={styles.exitModalBackdrop}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isSaving) onClose();
          }}
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="exit-onboarding-title"
            aria-describedby="exit-onboarding-description"
            aria-busy={isSaving}
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 15 }}
            transition={{ duration: 0.2 }}
            className={styles.exitModalCard}
          >
            {!isSaving && (
              <button
                ref={initialFocusRef}
                type="button"
                onClick={onClose}
                className={styles.exitModalClose}
                aria-label="Close exit onboarding dialog"
              >
                <XMarkIcon size={18} color="currentColor" />
              </button>
            )}

            <div className={styles.exitModalHeader}>
              <div className={styles.exitModalIcon} aria-hidden="true">
                <AlertCircleIcon size={24} color="currentColor" />
              </div>
              <div>
                <h2 id="exit-onboarding-title" className={styles.exitModalTitle}>
                  Exit Onboarding Setup?
                </h2>
                <p className={styles.exitModalKicker}>
                  Progress will be preserved
                </p>
              </div>
            </div>

            <p id="exit-onboarding-description" className={styles.exitModalText}>
              Are you sure you want to go back? Your current configurations and
              API setups will be safely saved to your account and local workspace.
              You will be logged out so you can log back in at any time to resume
              right where you left off.
            </p>

            <div className={styles.exitModalActions}>
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                className={styles.exitModalCancel}
              >
                Stay on Page
              </button>

              <button
                type="button"
                onClick={onConfirm}
                disabled={isSaving}
                className={styles.exitModalConfirm}
              >
                {isSaving && (
                  <span className={styles.spinAnimation} aria-hidden="true">
                    <SpinnerIcon size={16} color="currentColor" />
                  </span>
                )}
                <span>
                  {isSaving ? "Saving & Logging Out..." : "Save Progress & Log Out"}
                </span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default ExitOnboardingModal;
