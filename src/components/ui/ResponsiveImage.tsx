import { assetUrl, imageSrcSet } from "@/lib/assets";
import type { DescriptiveImageAsset } from "@/types/content";

import { AssetImage } from "./AssetImage";

type ResponsiveImageProps = Readonly<{
  image: DescriptiveImageAsset;
  sizes: string;
  eager?: boolean;
  desktopImage?: DescriptiveImageAsset;
}>;

export function ResponsiveImage({ image, sizes, eager = false, desktopImage }: ResponsiveImageProps) {
  return (
    <picture>
      {desktopImage && <source media="(min-width: 821px)" type="image/webp" srcSet={assetUrl(desktopImage.path)} width={desktopImage.width} height={desktopImage.height} />}
      {!!image.sources?.length && <source type="image/webp" srcSet={imageSrcSet(image)} sizes={sizes} />}
      <AssetImage image={image} loading={eager ? "eager" : "lazy"} priority={eager} />
    </picture>
  );
}
