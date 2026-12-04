/* eslint-disable @next/next/no-img-element -- Preserva os PNGs originais e os picture/srcset WebP ja preparados, sem recompressao. */
import { assetUrl } from "@/lib/assets";
import type { ImageAsset } from "@/types/content";

type AssetImageProps = Readonly<{
  image: ImageAsset;
  alt?: string;
  className?: string;
  loading?: "eager" | "lazy";
  priority?: boolean;
}>;

export function AssetImage({ image, alt = image.alt ?? "", className = "", loading = "lazy", priority = false }: AssetImageProps) {
  return <img className={className} src={assetUrl(image.path)} alt={alt} width={image.width} height={image.height} loading={loading} fetchPriority={priority ? "high" : "auto"} decoding="async" />;
}
