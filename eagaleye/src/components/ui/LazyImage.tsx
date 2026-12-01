import { useEffect, useState, type ImgHTMLAttributes, type ReactNode } from "react";
import clsx from "clsx";

type ImageLoadState = "loading" | "loaded" | "error";

interface LazyImageProps
  extends Omit<
    ImgHTMLAttributes<HTMLImageElement>,
    "src" | "alt" | "className" | "loading" | "decoding" | "onLoad" | "onError"
  > {
  src?: string | null;
  alt: string;
  className?: string;
  /** Native lazy-loading hint. Defaults to `lazy`; use `eager` for above-the-fold or printable images. */
  loading?: "lazy" | "eager";
  decoding?: "async" | "sync" | "auto";
  /** Rendered when the source is missing or fails to load. */
  fallback?: ReactNode;
  onError?: () => void;
  onLoad?: () => void;
}

/**
 * Image with a built-in loading placeholder and native lazy loading.
 *
 * While the image is being fetched the element shows a pulsing skeleton,
 * then fades in once decoded. Images below the fold are only requested when
 * they scroll near the viewport (`loading="lazy"`).
 */
const LazyImage = ({
  src,
  alt,
  className,
  loading = "lazy",
  decoding = "async",
  fallback = null,
  onError,
  onLoad,
  draggable = false,
  ...rest
}: LazyImageProps) => {
  const [state, setState] = useState<ImageLoadState>("loading");

  useEffect(() => {
    setState("loading");
  }, [src]);

  if (!src || state === "error") {
    return <>{fallback}</>;
  }

  return (
    <img
      {...rest}
      src={src}
      alt={alt}
      draggable={draggable}
      loading={loading}
      decoding={decoding}
      onLoad={() => {
        setState("loaded");
        onLoad?.();
      }}
      onError={() => {
        setState("error");
        onError?.();
      }}
      className={clsx(
        "transition-opacity duration-500",
        state === "loaded"
          ? "opacity-100"
          : "animate-pulse bg-primary-100 dark:bg-night-raised",
        className,
      )}
    />
  );
};

export default LazyImage;
export type { LazyImageProps };
