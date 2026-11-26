import React, { useState, useEffect } from "react";
import styles from "../../../../styles/fieldrenderer.module.css";
import { getProxiedImageUrl, getRawImageUrl } from "./getproxiedimageurl";
import { RenderImageProps } from "../../../../interfaces/mcp/renderimageprops.interface";

import { getWeatherConditionSvg } from "../../../../assets/icons/WeatherIcons";
import { ImagePlaceholderIcon } from "../../../../assets/icons/WidgetIcons";

export const renderImage = (
  value: unknown,
  alt = "Image",
  variant?: "cover" | "contain" | "avatar",
): React.ReactNode => {
  return <ImageField value={value} alt={alt} variant={variant} />;
};

const ImageField: React.FC<RenderImageProps> = ({ value, alt, variant }) => {
  const rawSrc = getRawImageUrl(value);
  const proxiedSrc = getProxiedImageUrl(value);

  const [currentSrc, setCurrentSrc] = useState<string | null>(
    rawSrc || proxiedSrc,
  );
  const [hasError, setHasError] = useState(false);

  // Re-seed when the source changes (e.g. a gallery thumbnail switches the
  // main image). useState only seeds once, so without this the <img> keeps
  // the original source. Generic — applies to every company's images.
  useEffect(() => {
    setCurrentSrc(rawSrc || proxiedSrc);
    setHasError(false);
  }, [rawSrc, proxiedSrc]);

  const handleError = () => {
    if (currentSrc === rawSrc && proxiedSrc && proxiedSrc !== rawSrc) {
      setCurrentSrc(proxiedSrc);
    } else {
      setHasError(true);
    }
  };

  if (hasError || !currentSrc) {
    return <ImageFallback alt={alt} />;
  }

  const imageClass =
    variant === "cover"
      ? styles.imageCover
      : variant === "contain"
        ? styles.imageContain
        : styles.image;

  return (
    <div
      className={`${styles.imageWrapper} ${
        variant === "cover" || variant === "contain"
          ? styles.imageWrapperFull
          : ""
      }`}
    >
      <img
        src={currentSrc}
        alt={alt}
        className={imageClass}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={handleError}
      />
    </div>
  );
};


const ImageFallback: React.FC<{ alt?: string }> = ({ alt }) => {
  if (alt && /weather|rain|cloud|sun|clear|patchy|overcast|snow|drizzle|thunder/i.test(alt)) {
    return (
      <div className={`${styles.imageFallback} ${styles.imageFallbackTransparent}`}>
        {getWeatherConditionSvg(alt, 36)}
      </div>
    );
  }
  return (
    <div className={styles.imageFallback} aria-label="Image unavailable">
      <ImagePlaceholderIcon size={24} strokeWidth={1.5} />
    </div>
  );
};
