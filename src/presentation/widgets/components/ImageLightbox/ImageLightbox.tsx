import React, { useEffect, useCallback, useState } from "react";
import { createPortal } from "react-dom";
import { getProxiedImageUrl, getRawImageUrl } from "../../helper/RenderImage/getproxiedimageurl";
import styles from "../../../../styles/imagelightbox.module.css";
import CloseIcon from "../../../../assets/icons/CloseIcon";
import LeftArrowIcon from "../../../../assets/icons/LeftArrow";
import RightArrowIcon from "../../../../assets/icons/RightArrow";

export interface ImageLightboxProps {
  src: string | null;
  alt?: string;
  isOpen: boolean;
  onClose: () => void;
  images?: string[];
  currentIndex?: number;
  onNavigate?: (index: number) => void;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({
  src,
  alt = "Preview",
  isOpen,
  onClose,
  images = [],
  currentIndex = 0,
  onNavigate,
}) => {
  const [touchStart, setTouchStart] = useState<number | null>(null);

  const hasMultiple = images.length > 1;

  const goToPrev = useCallback(() => {
    if (!hasMultiple || !onNavigate) return;
    const prev = currentIndex > 0 ? currentIndex - 1 : images.length - 1;
    onNavigate(prev);
  }, [currentIndex, images.length, hasMultiple, onNavigate]);

  const goToNext = useCallback(() => {
    if (!hasMultiple || !onNavigate) return;
    const next = currentIndex < images.length - 1 ? currentIndex + 1 : 0;
    onNavigate(next);
  }, [currentIndex, images.length, hasMultiple, onNavigate]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") goToPrev();
      if (e.key === "ArrowRight") goToNext();
    };
    window.addEventListener("keydown", handleKeyDown);

    // Scroll to top and lock body scroll so the fixed backdrop covers
    // the current viewport (avoids issues when iframe is scrolled).
    const body = document.body;
    const wasScrollLocked = body.classList.contains(styles.scrollLocked);
    window.scrollTo(0, 0);
    body.classList.add(styles.scrollLocked);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (!wasScrollLocked) body.classList.remove(styles.scrollLocked);
    };
  }, [isOpen, onClose, goToPrev, goToNext]);

  const handleTouchStart = (e: React.TouchEvent) => {
    setTouchStart(e.touches[0].clientX);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStart === null) return;
    const diff = touchStart - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 50) {
      if (diff > 0) goToNext();
      else goToPrev();
    }
    setTouchStart(null);
  };

  if (!isOpen || !src) return null;

  const activeSrc = images[currentIndex] || src;
  const proxied = getRawImageUrl(activeSrc) || getProxiedImageUrl(activeSrc) || activeSrc;

  const content = (
    <div
      className={`${styles.backdrop} ${isOpen ? styles.backdropOpen : ""}`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      role="dialog"
      aria-modal="true"
    >
      <div className={styles.container}>
        <button
          type="button"
          className={styles.closeButton}
          onClick={onClose}
          aria-label="Close image preview"
        >
          <CloseIcon size={22} />
        </button>

        {hasMultiple && (
          <button
            type="button"
            className={`${styles.navButton} ${styles.navButtonLeft}`}
            onClick={goToPrev}
            aria-label="Previous image"
          >
            <LeftArrowIcon size={24} />
          </button>
        )}

        <img src={proxied} alt={alt} className={styles.image} />

        {hasMultiple && (
          <button
            type="button"
            className={`${styles.navButton} ${styles.navButtonRight}`}
            onClick={goToNext}
            aria-label="Next image"
          >
            <RightArrowIcon size={24} />
          </button>
        )}

        {hasMultiple && (
          <div className={styles.counter}>
            {currentIndex + 1} / {images.length}
          </div>
        )}

        {hasMultiple && images.length <= 10 && (
          <div className={styles.thumbnailStrip}>
            {images.map((img, idx) => {
              const thumbProxied = getRawImageUrl(img) || getProxiedImageUrl(img) || img;
              return (
                <button
                  key={`lb-thumb-${idx}`}
                  type="button"
                  className={`${styles.thumb} ${idx === currentIndex ? styles.thumbActive : ""}`}
                  onClick={() => onNavigate?.(idx)}
                  aria-label={`View image ${idx + 1}`}
                >
                  <img src={thumbProxied} alt={`Thumbnail ${idx + 1}`} />
                </button>
              );
            })}
          </div>
        )}

        {alt && <p className={styles.caption}>{alt}</p>}
      </div>
    </div>
  );

  return createPortal(content, document.body);
};
