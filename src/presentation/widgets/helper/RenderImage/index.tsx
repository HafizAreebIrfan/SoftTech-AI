import React, { useState } from "react";
import styles from "../../../../styles/fieldrenderer.module.css";
import { getRawImageUrl } from "./getproxiedimageurl";
import { RenderImageProps } from "../../../../interfaces/mcp/renderimageprops.interface";

import { ImagePlaceholderIcon } from "../../../../assets/icons/WidgetIcons";

export const renderImage = (
  value: unknown,
  alt = "Image",
  variant?: "cover" | "contain" | "avatar",
): React.ReactNode => {
  return <ImageField value={value} alt={alt} variant={variant} />;
};

const ImageField: React.FC<RenderImageProps> = ({ value, alt, variant }) => {
  const src = getRawImageUrl(value);
  const imageClass = variant === "cover" ? styles.imageCover : variant === "contain" ? styles.imageContain : styles.image;

  return (
    <div className={`${styles.imageWrapper} ${variant === "cover" || variant === "contain" ? styles.imageWrapperFull : ""}`}>
      <WidgetImage key={src} src={src} alt={alt} className={imageClass} lazy />
    </div>
  );
};

export function WidgetImage({ src, alt, className, lazy }: { src: string | null; alt?: string; className?: string; lazy?: boolean }) {
  const [attempt, setAttempt] = useState(0);
  const allowCrossOrigin = Boolean(src?.startsWith("https://"));
  if (!src || attempt > (allowCrossOrigin ? 1 : 0)) return <ImageFallback alt={alt} />;
  return <img
    key={attempt}
    crossOrigin={allowCrossOrigin && attempt === 0 ? "anonymous" : undefined}
    referrerPolicy="no-referrer"
    src={src}
    alt={alt}
    className={className}
    loading={lazy ? "lazy" : undefined}
    onError={() => setAttempt(attempt + 1)}
  />;
}


const ImageFallback: React.FC<{ alt?: string }> = ({ alt }) => (
  <div className={styles.imageFallback} role="img" aria-label={alt ? `Image unavailable: ${alt}` : "Image unavailable"}>
    <ImagePlaceholderIcon size={24} strokeWidth={1.5} />
  </div>
);
