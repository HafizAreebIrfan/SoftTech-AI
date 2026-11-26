import viewStyles from "../../../styles/CheckoutRedirectModal.presentation.module.css";
import React, { FC } from "react";
import { XMarkIcon, AlertCircleIcon, DevicesIcon, ExternalLinkIcon } from "../../../assets/icons";

interface CheckoutRedirectModalProps {
  isOpen: boolean;
  onClose: () => void;
  platformType?: "web" | "mobile" | "both";
  webCheckoutUrl?: string;
  mobileDeepLink?: string;
  paramsContext?: Record<string, any>;
  colors: Record<string, string>;
}

export const CheckoutRedirectModal: FC<CheckoutRedirectModalProps> = ({
  isOpen,
  onClose,
  platformType = "web",
  webCheckoutUrl,
  mobileDeepLink,
  paramsContext = {},
  colors,
}) => {
  if (!isOpen) return null;

  const isMobileDevice = typeof window !== "undefined" && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);

  const buildUrlWithParams = (baseUrl?: string): string => {
    if (!baseUrl) return "#";
    try {
      const url = new URL(baseUrl.startsWith("http") ? baseUrl : `https://${baseUrl}`);
      Object.entries(paramsContext).forEach(([k, v]) => {
        if (v !== undefined && v !== null) {
          url.searchParams.set(k, String(v));
        }
      });
      return url.toString();
    } catch {
      return baseUrl;
    }
  };

  const finalWebUrl = buildUrlWithParams(webCheckoutUrl);
  const finalMobileUrl = buildUrlWithParams(mobileDeepLink);

  const handleWebOpen = () => {
    if (finalWebUrl && finalWebUrl !== "#") {
      window.open(finalWebUrl, "_blank", "noopener,noreferrer");
    }
  };

  const handleMobileOpen = () => {
    if (finalMobileUrl && finalMobileUrl !== "#") {
      window.location.href = finalMobileUrl;
    }
  };

  // Generate Google Chart API QR Code URL for desktop mobile fallback
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
    finalMobileUrl !== "#" ? finalMobileUrl : finalWebUrl,
  )}`;

  return (
    <div
      className={viewStyles.layout1}
    >
      <div
        className={viewStyles.text2}
      >
        <button
          onClick={onClose}
          className={viewStyles.button3}
        >
          <XMarkIcon size={18} color={colors.TextBody || "#a1a1aa"} />
        </button>

        <h3 className={viewStyles.heading4} >
          {platformType === "mobile" && !isMobileDevice ? "Scan QR for Mobile App Checkout" : "Proceed to Official Checkout"}
        </h3>

        <p className={viewStyles.paragraph5} >
          {platformType === "mobile" && !isMobileDevice
            ? "This checkout is configured for Mobile App. Scan the QR code below on your mobile phone to complete checkout."
            : "Complete your payment & checkout securely on the official platform with pre-filled context."}
        </p>

        {/* Mobile App Only on Desktop: Render QR Code */}
        {platformType === "mobile" && !isMobileDevice ? (
          <div className={viewStyles.layout6} >
            <div className={viewStyles.surface7} >
              <img src={qrCodeUrl} alt="Mobile Checkout QR Code" className={viewStyles.layout8}  />
            </div>
            <span className={viewStyles.text9} >
              <AlertCircleIcon size={14} /> Mobile App Deep Link detected on Desktop PC
            </span>
          </div>
        ) : (
          <div className={viewStyles.layout10} >
            {(platformType === "web" || platformType === "both") && webCheckoutUrl && (
              <button
                onClick={handleWebOpen}
                className={viewStyles.button11}
              >
                Open Official Web Checkout <ExternalLinkIcon size={14} />
              </button>
            )}

            {(platformType === "mobile" || platformType === "both") && mobileDeepLink && isMobileDevice && (
              <button
                onClick={handleMobileOpen}
                className={viewStyles.button12}
              >
                Open Mobile App Deep Link <DevicesIcon size={14} />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
